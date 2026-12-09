//! 새벽장부 (Saebyeok Ledger)
//!
//! 부산공동어시장 위판 매출채권(중도매인 외상)을 회차(Series) 단위로 묶어
//! 위판 즉시 할인 선지급하고, 만기 시 후순위(운영사) → 선순위(투자자) 워터폴로 정산한다.
//!
//! - 결제 토큰 dKRW: SPL Token-2022, 무확장(82 bytes), decimals 6
//! - 선순위 증권 srToken: 회차별 PDA 민트 (Token-2022, decimals 6, mint/freeze authority = Series PDA)
//! - 회차 Vault: PDA 토큰 계정 (mint = dKRW, authority = Series PDA)
//! - 모든 이체는 token_interface::transfer_checked
//! - 모든 금액 연산은 u128 중간값 + checked_* + floor
//!
//! 쿠폰: 회차 쿠폰율(series coupon bps) 기준 `coupon_cap = floor(S * coupon_bps / 10_000)`
//! (연율 환산 아님 — 90초 가속 회차와 15일 회차 모두에서 동일하게 해석된다)

use anchor_lang::prelude::*;
use anchor_spl::token_2022::Token2022;
use anchor_spl::token_interface::{self, Burn, Mint, MintTo, TokenAccount, TransferChecked};

declare_id!("6JNKQmnecZ7nsG8VM5fJxrpp7AUAq7zzUvhQE9aXGRoG");

pub const BPS_DENOM: u64 = 10_000;
pub const TOKEN_DECIMALS: u8 = 6;
/// SPL Token(-2022) base Mint 길이. 확장이 하나라도 붙으면 이보다 길어진다.
pub const BASE_MINT_LEN: usize = 82;
pub const MAX_SEED_TAG_LEN: usize = 32;

pub const MARKET_SEED: &[u8] = b"market";
pub const GROUP_SEED: &[u8] = b"group";
pub const LINE_SEED: &[u8] = b"line";
pub const SERIES_SEED: &[u8] = b"series";
pub const SENIOR_MINT_SEED: &[u8] = b"senior_mint";
pub const VAULT_SEED: &[u8] = b"vault";
pub const RECEIVABLE_SEED: &[u8] = b"receivable";

#[program]
pub mod saebyeok_ledger {
    use super::*;

    // ───────────────────────────── 1. init_market ─────────────────────────────
    pub fn init_market(
        ctx: Context<InitMarket>,
        seed_tag: String,
        total_limit: u64,
        max_line_cap: u64,
    ) -> Result<()> {
        require!(
            !seed_tag.is_empty() && seed_tag.len() <= MAX_SEED_TAG_LEN,
            ErrorCode::MathOverflow
        );
        require!(total_limit > 0, ErrorCode::ZeroAmount);
        require!(max_line_cap > 0, ErrorCode::ZeroAmount);

        let operator = ctx.accounts.operator.key();
        let auctioneer = ctx.accounts.auctioneer.key();
        let liquidator = ctx.accounts.liquidator.key();
        require!(
            operator != auctioneer && operator != liquidator && auctioneer != liquidator,
            ErrorCode::DuplicateRoleKey
        );

        // dKRW: Token-2022 소유 + 무확장(정확히 82 bytes) + freeze authority 없음
        let mint_info = ctx.accounts.settlement_mint.to_account_info();
        require!(
            mint_info.data_len() == BASE_MINT_LEN && *mint_info.owner == Token2022::id(),
            ErrorCode::InvalidMint
        );
        require!(
            ctx.accounts.settlement_mint.decimals == TOKEN_DECIMALS,
            ErrorCode::InvalidMint
        );
        require!(
            ctx.accounts.settlement_mint.freeze_authority.is_none(),
            ErrorCode::InvalidMint
        );

        let treasury = &ctx.accounts.operator_treasury;
        require!(
            treasury.mint == ctx.accounts.settlement_mint.key(),
            ErrorCode::InvalidMint
        );

        let market = &mut ctx.accounts.market;
        market.operator = operator;
        market.operator_treasury = treasury.key();
        market.auctioneer = auctioneer;
        market.liquidator = liquidator;
        market.settlement_mint = ctx.accounts.settlement_mint.key();
        market.total_limit = total_limit;
        market.total_exposure = 0;
        market.max_line_cap = max_line_cap;
        market.seed_tag = seed_tag.clone();
        market.bump = ctx.bumps.market;

        emit!(MarketInitialized {
            market: market.key(),
            operator,
            auctioneer,
            liquidator,
            settlement_mint: market.settlement_mint,
            operator_treasury: market.operator_treasury,
            total_limit,
            max_line_cap,
            seed_tag,
        });
        Ok(())
    }

    // ───────────────────────────── 2. open_group ─────────────────────────────
    pub fn open_group(ctx: Context<OpenGroup>, group_id: u32, limit: u64) -> Result<()> {
        require!(limit > 0, ErrorCode::ZeroAmount);
        let group = &mut ctx.accounts.group;
        group.market = ctx.accounts.market.key();
        group.group_id = group_id;
        group.limit = limit;
        group.exposure = 0;
        group.bump = ctx.bumps.group;

        emit!(GroupOpened {
            market: group.market,
            group: group.key(),
            group_id,
            limit,
        });
        Ok(())
    }

    // ───────────────────────────── 3. open_line ─────────────────────────────
    pub fn open_line(ctx: Context<OpenLine>, limit: u64) -> Result<()> {
        let market = &ctx.accounts.market;
        let buyer = ctx.accounts.buyer.key();
        require!(
            buyer != market.operator && buyer != market.auctioneer && buyer != market.liquidator,
            ErrorCode::DuplicateRoleKey
        );
        require!(
            ctx.accounts.group.market == market.key(),
            ErrorCode::InvalidGroup
        );
        require!(limit > 0, ErrorCode::ZeroAmount);
        require!(limit <= market.max_line_cap, ErrorCode::OverrideCapExceeded);

        let line = &mut ctx.accounts.line;
        line.market = market.key();
        line.buyer = buyer;
        line.group = ctx.accounts.group.key();
        line.limit = limit;
        line.exposure = 0;
        line.state = LineState::Active;
        line.override_expiry = 0;
        line.base_limit = limit;
        line.bump = ctx.bumps.line;

        emit!(LineOpened {
            market: line.market,
            line: line.key(),
            buyer,
            group: line.group,
            limit,
        });
        Ok(())
    }

    // ───────────────────────────── 4. open_series ─────────────────────────────
    pub fn open_series(
        ctx: Context<OpenSeries>,
        series_id: u32,
        tenor_secs: i64,
        grace_secs: i64,
        disc_bps: u16,
        coupon_bps: u16,
        min_sub_bps: u16,
    ) -> Result<()> {
        require!(tenor_secs > 0, ErrorCode::ZeroAmount);
        require!(
            tenor_secs <= 180 * 86_400 && grace_secs >= 0 && grace_secs <= 30 * 86_400,
            ErrorCode::MathOverflow
        );
        require!(
            (disc_bps as u64) <= BPS_DENOM
                && (coupon_bps as u64) <= BPS_DENOM
                && (min_sub_bps as u64) <= BPS_DENOM,
            ErrorCode::MathOverflow
        );

        let series = &mut ctx.accounts.series;
        series.market = ctx.accounts.market.key();
        series.series_id = series_id;
        series.state = SeriesState::Funding;
        series.tenor_secs = tenor_secs;
        series.grace_secs = grace_secs;
        series.activated_ts = 0;
        series.due_ts = 0;
        series.sale_cutoff_ts = 0;
        series.disc_bps = disc_bps;
        series.coupon_bps = coupon_bps;
        series.min_sub_bps = min_sub_bps;
        series.senior_mint = ctx.accounts.senior_mint.key();
        series.vault = ctx.accounts.vault.key();
        series.junior_deposited = 0;
        series.senior_subscribed = 0;
        series.total_advanced = 0;
        series.total_repaid = 0;
        series.committed_advance = 0;
        series.open_count = 0;
        series.coupon_cap = 0;
        series.senior_pool_total = 0;
        series.senior_pool_rem = 0;
        series.junior_payout = 0;
        series.junior_loss = 0;
        series.senior_shortfall = 0;
        series.bump = ctx.bumps.series;

        emit!(SeriesOpened {
            market: series.market,
            series: series.key(),
            series_id,
            senior_mint: series.senior_mint,
            vault: series.vault,
            tenor_secs,
            grace_secs,
            disc_bps,
            coupon_bps,
            min_sub_bps,
        });
        Ok(())
    }

    // ───────────────────────────── 5. deposit_junior ─────────────────────────────
    pub fn deposit_junior(ctx: Context<DepositJunior>, amount: u64) -> Result<()> {
        require!(amount > 0, ErrorCode::ZeroAmount);
        require!(
            ctx.accounts.series.state == SeriesState::Funding,
            ErrorCode::NotFundingPhase
        );

        token_interface::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.operator_treasury.to_account_info(),
                    mint: ctx.accounts.settlement_mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.operator.to_account_info(),
                },
            ),
            amount,
            TOKEN_DECIMALS,
        )?;

        let series = &mut ctx.accounts.series;
        series.junior_deposited = series
            .junior_deposited
            .checked_add(amount)
            .ok_or(ErrorCode::MathOverflow)?;

        emit!(JuniorDeposited {
            series: series.key(),
            amount,
            junior_deposited: series.junior_deposited,
        });
        Ok(())
    }

    // ───────────────────────────── 6. subscribe_senior ─────────────────────────────
    pub fn subscribe_senior(ctx: Context<SubscribeSenior>, amount: u64) -> Result<()> {
        require!(amount > 0, ErrorCode::ZeroAmount);
        require!(
            ctx.accounts.series.state == SeriesState::Funding,
            ErrorCode::NotFundingPhase
        );
        let investor = ctx.accounts.investor.key();
        let market = &ctx.accounts.market;
        require!(
            investor != market.operator
                && investor != market.auctioneer
                && investor != market.liquidator,
            ErrorCode::DuplicateRoleKey
        );

        // investor dKRW → vault
        token_interface::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.investor_dkrw.to_account_info(),
                    mint: ctx.accounts.settlement_mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.investor.to_account_info(),
                },
            ),
            amount,
            TOKEN_DECIMALS,
        )?;

        // srToken 1:1 민트 (Series PDA 서명)
        let market_key = ctx.accounts.series.market;
        let id_bytes = ctx.accounts.series.series_id.to_le_bytes();
        let bump = [ctx.accounts.series.bump];
        let seeds: &[&[u8]] = &[SERIES_SEED, market_key.as_ref(), &id_bytes, &bump];
        let signer: &[&[&[u8]]] = &[seeds];

        token_interface::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                MintTo {
                    mint: ctx.accounts.senior_mint.to_account_info(),
                    to: ctx.accounts.investor_senior.to_account_info(),
                    authority: ctx.accounts.series.to_account_info(),
                },
                signer,
            ),
            amount,
        )?;

        let series = &mut ctx.accounts.series;
        series.senior_subscribed = series
            .senior_subscribed
            .checked_add(amount)
            .ok_or(ErrorCode::MathOverflow)?;

        emit!(SeniorSubscribed {
            series: series.key(),
            investor,
            amount,
            senior_subscribed: series.senior_subscribed,
        });
        Ok(())
    }

    // ───────────────────────────── 7. activate_series ─────────────────────────────
    pub fn activate_series(
        ctx: Context<ActivateSeries>,
        sale_cutoff_offset_secs: i64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let series = &mut ctx.accounts.series;
        require!(
            series.state == SeriesState::Funding,
            ErrorCode::NotFundingPhase
        );

        let s = series.senior_subscribed;
        let j = series.junior_deposited;
        require!(s > 0, ErrorCode::ZeroAmount);

        // J * 10000 >= S * min_sub_bps
        let lhs = (j as u128)
            .checked_mul(BPS_DENOM as u128)
            .ok_or(ErrorCode::MathOverflow)?;
        let rhs = (s as u128)
            .checked_mul(series.min_sub_bps as u128)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(lhs >= rhs, ErrorCode::InsufficientSubordination);

        require!(sale_cutoff_offset_secs >= 0, ErrorCode::SaleCutoffPassed);
        require!(
            sale_cutoff_offset_secs <= series.tenor_secs,
            ErrorCode::SaleCutoffPassed
        );

        let due_ts = now
            .checked_add(series.tenor_secs)
            .ok_or(ErrorCode::MathOverflow)?;
        let sale_cutoff_ts = now
            .checked_add(sale_cutoff_offset_secs)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(sale_cutoff_ts <= due_ts, ErrorCode::SaleCutoffPassed);

        // 회차 쿠폰율: floor(S * coupon_bps / 10000)
        let coupon_cap = mul_div_floor(s, series.coupon_bps as u64, BPS_DENOM)?;

        series.state = SeriesState::Active;
        series.activated_ts = now;
        series.due_ts = due_ts;
        series.sale_cutoff_ts = sale_cutoff_ts;
        series.coupon_cap = coupon_cap;

        emit!(SeriesActivated {
            series: series.key(),
            activated_ts: now,
            due_ts,
            sale_cutoff_ts,
            junior_deposited: j,
            senior_subscribed: s,
            coupon_cap,
        });
        Ok(())
    }

    // ───────────────────────────── 8. record_sale (+ 원자 선지급) ─────────────────────────────
    pub fn record_sale(
        ctx: Context<RecordSale>,
        lot_id: u32,
        face_amount: u64,
        species_code: u16,
        weight_kg: u32,
        unit_price: u32,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;

        require!(
            ctx.accounts.series.state == SeriesState::Active,
            ErrorCode::SeriesNotActive
        );
        require!(face_amount > 0, ErrorCode::ZeroAmount);

        // 역할/상태 검증 (고정 순서)
        require_keys_eq!(
            ctx.accounts.buyer.key(),
            ctx.accounts.line.buyer,
            ErrorCode::BuyerMismatch
        );
        require_keys_eq!(
            ctx.accounts.auctioneer.key(),
            ctx.accounts.market.auctioneer,
            ErrorCode::AuctioneerMismatch
        );
        require!(
            ctx.accounts.line.state == LineState::Active,
            ErrorCode::LineFrozen
        );
        require!(
            now <= ctx.accounts.series.sale_cutoff_ts,
            ErrorCode::SaleCutoffPassed
        );
        require_keys_eq!(
            ctx.accounts.line.group,
            ctx.accounts.group.key(),
            ErrorCode::InvalidGroup
        );

        // 3중 한도 (고정 순서: line → group → market)
        // 한시 증액(override_expiry)이 만료되었으면 base_limit으로 자동 복귀
        let effective_line_limit = if ctx.accounts.line.override_expiry != 0
            && now > ctx.accounts.line.override_expiry
        {
            ctx.accounts.line.base_limit
        } else {
            ctx.accounts.line.limit
        };
        let new_line_exp = ctx
            .accounts
            .line
            .exposure
            .checked_add(face_amount)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(
            new_line_exp <= effective_line_limit,
            ErrorCode::LineLimitExceeded
        );
        let new_group_exp = ctx
            .accounts
            .group
            .exposure
            .checked_add(face_amount)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(
            new_group_exp <= ctx.accounts.group.limit,
            ErrorCode::GroupLimitExceeded
        );
        let new_market_exp = ctx
            .accounts
            .market
            .total_exposure
            .checked_add(face_amount)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(
            new_market_exp <= ctx.accounts.market.total_limit,
            ErrorCode::MarketLimitExceeded
        );

        // 할인 선지급
        let fee = mul_div_floor(face_amount, ctx.accounts.series.disc_bps as u64, BPS_DENOM)?;
        let adv = face_amount
            .checked_sub(fee)
            .ok_or(ErrorCode::MathOverflow)?;

        let capacity = ctx
            .accounts
            .series
            .junior_deposited
            .checked_add(ctx.accounts.series.senior_subscribed)
            .ok_or(ErrorCode::MathOverflow)?;
        let new_committed = ctx
            .accounts
            .series
            .committed_advance
            .checked_add(adv)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(new_committed <= capacity, ErrorCode::SeriesCapacityExceeded);

        // Vault → operator_treasury : adv 즉시 이체 (Series PDA 서명)
        if adv > 0 {
            let market_key = ctx.accounts.series.market;
            let id_bytes = ctx.accounts.series.series_id.to_le_bytes();
            let bump = [ctx.accounts.series.bump];
            let seeds: &[&[u8]] = &[SERIES_SEED, market_key.as_ref(), &id_bytes, &bump];
            let signer: &[&[&[u8]]] = &[seeds];
            token_interface::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    TransferChecked {
                        from: ctx.accounts.vault.to_account_info(),
                        mint: ctx.accounts.settlement_mint.to_account_info(),
                        to: ctx.accounts.operator_treasury.to_account_info(),
                        authority: ctx.accounts.series.to_account_info(),
                    },
                    signer,
                ),
                adv,
                TOKEN_DECIMALS,
            )?;
        }

        // 상태 갱신
        let series = &mut ctx.accounts.series;
        series.total_advanced = series
            .total_advanced
            .checked_add(adv)
            .ok_or(ErrorCode::MathOverflow)?;
        series.committed_advance = new_committed;
        series.open_count = series
            .open_count
            .checked_add(1)
            .ok_or(ErrorCode::MathOverflow)?;
        let series_key = series.key();

        ctx.accounts.line.exposure = new_line_exp;
        ctx.accounts.group.exposure = new_group_exp;
        ctx.accounts.market.total_exposure = new_market_exp;

        let line_key = ctx.accounts.line.key();
        let buyer_key = ctx.accounts.buyer.key();
        let rcv = &mut ctx.accounts.receivable;
        rcv.series = series_key;
        rcv.lot_id = lot_id;
        rcv.buyer = buyer_key;
        rcv.line = line_key;
        rcv.face_amount = face_amount;
        rcv.advance_amount = adv;
        rcv.fee_amount = fee;
        rcv.paid = 0;
        rcv.status = ReceivableStatus::Open;
        rcv.species_code = species_code;
        rcv.weight_kg = weight_kg;
        rcv.unit_price = unit_price;
        rcv.created_ts = now;
        rcv.bump = ctx.bumps.receivable;

        emit!(SaleRecorded {
            series: series_key,
            receivable: rcv.key(),
            lot_id,
            buyer: buyer_key,
            line: line_key,
            face_amount,
            advance_amount: adv,
            fee_amount: fee,
            species_code,
            weight_kg,
            unit_price,
            line_exposure: new_line_exp,
            group_exposure: new_group_exp,
            market_exposure: new_market_exp,
            ts: now,
        });
        Ok(())
    }

    // ───────────────────────────── 9. repay ─────────────────────────────
    pub fn repay(ctx: Context<Repay>, amount: u64) -> Result<()> {
        require_keys_eq!(
            ctx.accounts.buyer.key(),
            ctx.accounts.receivable.buyer,
            ErrorCode::BuyerMismatch
        );
        require!(
            ctx.accounts.series.state != SeriesState::Settled,
            ErrorCode::SeriesSettled
        );
        require!(amount > 0, ErrorCode::ZeroAmount);
        let outstanding = ctx
            .accounts
            .receivable
            .face_amount
            .checked_sub(ctx.accounts.receivable.paid)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(amount <= outstanding, ErrorCode::RepayExceedsOutstanding);

        token_interface::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                TransferChecked {
                    from: ctx.accounts.buyer_dkrw.to_account_info(),
                    mint: ctx.accounts.settlement_mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.buyer.to_account_info(),
                },
            ),
            amount,
            TOKEN_DECIMALS,
        )?;

        let rcv = &mut ctx.accounts.receivable;
        rcv.paid = rcv
            .paid
            .checked_add(amount)
            .ok_or(ErrorCode::MathOverflow)?;
        let fully_paid = rcv.paid == rcv.face_amount;
        let was_open = rcv.status == ReceivableStatus::Open;
        if fully_paid {
            rcv.status = ReceivableStatus::Repaid;
        }
        let rcv_key = rcv.key();
        let paid_total = rcv.paid;
        let status = rcv.status;

        let series = &mut ctx.accounts.series;
        series.total_repaid = series
            .total_repaid
            .checked_add(amount)
            .ok_or(ErrorCode::MathOverflow)?;
        if fully_paid && was_open {
            series.open_count = series
                .open_count
                .checked_sub(1)
                .ok_or(ErrorCode::MathOverflow)?;
        }

        let line = &mut ctx.accounts.line;
        line.exposure = line
            .exposure
            .checked_sub(amount)
            .ok_or(ErrorCode::MathOverflow)?;
        let group = &mut ctx.accounts.group;
        group.exposure = group
            .exposure
            .checked_sub(amount)
            .ok_or(ErrorCode::MathOverflow)?;
        let market = &mut ctx.accounts.market;
        market.total_exposure = market
            .total_exposure
            .checked_sub(amount)
            .ok_or(ErrorCode::MathOverflow)?;

        emit!(RepaymentMade {
            series: series.key(),
            receivable: rcv_key,
            buyer: ctx.accounts.buyer.key(),
            amount,
            paid_total,
            status,
            total_repaid: series.total_repaid,
        });
        Ok(())
    }

    // ───────────────────────────── 10. mark_default ─────────────────────────────
    pub fn mark_default(ctx: Context<MarkDefault>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            ctx.accounts.series.state == SeriesState::Active,
            ErrorCode::SeriesNotActive
        );
        require!(
            ctx.accounts.receivable.status == ReceivableStatus::Open,
            ErrorCode::NotOpenReceivable
        );
        require!(
            ctx.accounts.receivable.paid < ctx.accounts.receivable.face_amount,
            ErrorCode::NotOpenReceivable
        );
        let defaultable_after = ctx
            .accounts
            .series
            .due_ts
            .checked_add(ctx.accounts.series.grace_secs)
            .ok_or(ErrorCode::MathOverflow)?;
        require!(now > defaultable_after, ErrorCode::NotYetDefaultable);

        // 노출액/후순위 잔액은 건드리지 않는다 (이중 계상 방지)
        let rcv = &mut ctx.accounts.receivable;
        rcv.status = ReceivableStatus::Defaulted;
        let series = &mut ctx.accounts.series;
        series.open_count = series
            .open_count
            .checked_sub(1)
            .ok_or(ErrorCode::MathOverflow)?;
        let line = &mut ctx.accounts.line;
        line.state = LineState::Frozen;

        emit!(ReceivableDefaulted {
            series: series.key(),
            receivable: rcv.key(),
            buyer: rcv.buyer,
            line: line.key(),
            face_amount: rcv.face_amount,
            paid: rcv.paid,
            outstanding: rcv.face_amount - rcv.paid,
            ts: now,
        });
        Ok(())
    }

    // ───────────────────────────── 11. override_limit ─────────────────────────────
    pub fn override_limit(
        ctx: Context<OverrideLimit>,
        new_limit: u64,
        expiry_ts: i64,
        reason_hash: [u8; 32],
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            new_limit <= ctx.accounts.market.max_line_cap,
            ErrorCode::OverrideCapExceeded
        );
        require!(expiry_ts > now, ErrorCode::OverrideCapExceeded);

        let line = &mut ctx.accounts.line;
        let old_limit = line.limit;
        line.limit = new_limit;
        line.override_expiry = expiry_ts;

        emit!(LimitOverridden {
            market: ctx.accounts.market.key(),
            line: line.key(),
            buyer: line.buyer,
            old_limit,
            new_limit,
            expiry_ts,
            reason_hash,
            operator: ctx.accounts.operator.key(),
            ts: now,
        });
        Ok(())
    }

    // ───────────────────────────── 12. settle_series ─────────────────────────────
    pub fn settle_series(ctx: Context<SettleSeries>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let state = ctx.accounts.series.state;
        require!(state != SeriesState::Settled, ErrorCode::AlreadySettled);

        let is_funding_cancel = state == SeriesState::Funding;
        if is_funding_cancel {
            // Funding 단계 취소·1:1 환불은 operator만 가능 (선순위 자금 영구 잠금 방지)
            require_keys_eq!(
                ctx.accounts.authority.key(),
                ctx.accounts.market.operator,
                ErrorCode::SeriesNotActive
            );
        } else {
            require!(state == SeriesState::Active, ErrorCode::SeriesNotActive);
            require!(now >= ctx.accounts.series.due_ts, ErrorCode::NotYetMature);
        }
        require!(
            ctx.accounts.series.open_count == 0,
            ErrorCode::ReceivablesOpen
        );

        let s_ref = &ctx.accounts.series;
        let j = s_ref.junior_deposited as u128;
        let s = s_ref.senior_subscribed as u128;
        let a = s_ref.total_advanced as u128;
        let r = s_ref.total_repaid as u128;
        let coupon = if is_funding_cancel {
            0u128
        } else {
            s_ref.coupon_cap as u128
        };

        // cash = J + S - A + R
        let cash = j
            .checked_add(s)
            .and_then(|v| v.checked_add(r))
            .and_then(|v| v.checked_sub(a))
            .ok_or(ErrorCode::MathOverflow)?;
        require!(
            (ctx.accounts.vault.amount as u128) >= cash,
            ErrorCode::VaultInvariant
        );

        let senior_target = s.checked_add(coupon).ok_or(ErrorCode::MathOverflow)?;
        let senior_pool = cash.min(senior_target);
        let junior_pool = cash
            .checked_sub(senior_pool)
            .ok_or(ErrorCode::MathOverflow)?;
        let junior_loss = j.saturating_sub(junior_pool);
        let senior_shortfall = senior_target.saturating_sub(senior_pool);

        let to_u64 = |v: u128| -> Result<u64> {
            u64::try_from(v).map_err(|_| error!(ErrorCode::MathOverflow))
        };
        let senior_pool = to_u64(senior_pool)?;
        let junior_pool = to_u64(junior_pool)?;
        let junior_loss = to_u64(junior_loss)?;
        let senior_shortfall = to_u64(senior_shortfall)?;
        let cash = to_u64(cash)?;

        if junior_pool > 0 {
            let market_key = ctx.accounts.series.market;
            let id_bytes = ctx.accounts.series.series_id.to_le_bytes();
            let bump = [ctx.accounts.series.bump];
            let seeds: &[&[u8]] = &[SERIES_SEED, market_key.as_ref(), &id_bytes, &bump];
            let signer: &[&[&[u8]]] = &[seeds];
            token_interface::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    TransferChecked {
                        from: ctx.accounts.vault.to_account_info(),
                        mint: ctx.accounts.settlement_mint.to_account_info(),
                        to: ctx.accounts.operator_treasury.to_account_info(),
                        authority: ctx.accounts.series.to_account_info(),
                    },
                    signer,
                ),
                junior_pool,
                TOKEN_DECIMALS,
            )?;
        }

        let series = &mut ctx.accounts.series;
        series.state = SeriesState::Settled;
        series.senior_pool_total = senior_pool;
        series.senior_pool_rem = senior_pool;
        series.junior_payout = junior_pool;
        series.junior_loss = junior_loss;
        series.senior_shortfall = senior_shortfall;

        emit!(SeriesSettled {
            series: series.key(),
            settled_by: ctx.accounts.authority.key(),
            cash,
            senior_pool,
            junior_pool,
            junior_loss,
            senior_shortfall,
            coupon_cap: series.coupon_cap,
            ts: now,
        });
        Ok(())
    }

    // ───────────────────────────── 13. redeem_senior ─────────────────────────────
    pub fn redeem_senior(ctx: Context<RedeemSenior>, amount: u64) -> Result<()> {
        require!(
            ctx.accounts.series.state == SeriesState::Settled,
            ErrorCode::SeriesNotSettled
        );
        require!(amount > 0, ErrorCode::ZeroAmount);

        // 라이브 supply 기준 비례 배분
        let supply = ctx.accounts.senior_mint.supply;
        require!(supply > 0, ErrorCode::MathOverflow);
        let pay = mul_div_floor(amount, ctx.accounts.series.senior_pool_rem, supply)?;
        require!(
            pay > 0 || ctx.accounts.series.senior_pool_rem == 0,
            ErrorCode::ZeroAmount
        );

        // srToken 소각 (investor 서명)
        token_interface::burn(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Burn {
                    mint: ctx.accounts.senior_mint.to_account_info(),
                    from: ctx.accounts.investor_senior.to_account_info(),
                    authority: ctx.accounts.investor.to_account_info(),
                },
            ),
            amount,
        )?;

        if pay > 0 {
            let market_key = ctx.accounts.series.market;
            let id_bytes = ctx.accounts.series.series_id.to_le_bytes();
            let bump = [ctx.accounts.series.bump];
            let seeds: &[&[u8]] = &[SERIES_SEED, market_key.as_ref(), &id_bytes, &bump];
            let signer: &[&[&[u8]]] = &[seeds];
            token_interface::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.to_account_info(),
                    TransferChecked {
                        from: ctx.accounts.vault.to_account_info(),
                        mint: ctx.accounts.settlement_mint.to_account_info(),
                        to: ctx.accounts.investor_dkrw.to_account_info(),
                        authority: ctx.accounts.series.to_account_info(),
                    },
                    signer,
                ),
                pay,
                TOKEN_DECIMALS,
            )?;
        }

        let series = &mut ctx.accounts.series;
        series.senior_pool_rem = series
            .senior_pool_rem
            .checked_sub(pay)
            .ok_or(ErrorCode::MathOverflow)?;

        emit!(SeniorRedeemed {
            series: series.key(),
            investor: ctx.accounts.investor.key(),
            burned: amount,
            paid: pay,
            supply_before: supply,
            senior_pool_rem: series.senior_pool_rem,
        });
        Ok(())
    }

    // ───────────────────────────── 14. write_off_receivable ─────────────────────────────
    /// 정산 완료(Settled) 회차의 연체(Defaulted) 채권 잔여 노출을 상각 처리하여
    /// 동일 그룹/시장 한도의 영구 잠식을 방지한다. (연체 중도매인의 line.state는 Frozen 유지)
    pub fn write_off_receivable(ctx: Context<WriteOffReceivable>) -> Result<()> {
        require!(
            ctx.accounts.series.state == SeriesState::Settled,
            ErrorCode::SeriesNotSettled
        );
        require!(
            ctx.accounts.receivable.status == ReceivableStatus::Defaulted,
            ErrorCode::NotOpenReceivable
        );

        let rcv = &mut ctx.accounts.receivable;
        let unpaid = rcv
            .face_amount
            .checked_sub(rcv.paid)
            .ok_or(ErrorCode::MathOverflow)?;
        rcv.status = ReceivableStatus::WrittenOff;

        let line = &mut ctx.accounts.line;
        line.exposure = line
            .exposure
            .checked_sub(unpaid)
            .ok_or(ErrorCode::MathOverflow)?;
        let group = &mut ctx.accounts.group;
        group.exposure = group
            .exposure
            .checked_sub(unpaid)
            .ok_or(ErrorCode::MathOverflow)?;
        let market = &mut ctx.accounts.market;
        market.total_exposure = market
            .total_exposure
            .checked_sub(unpaid)
            .ok_or(ErrorCode::MathOverflow)?;

        emit!(ReceivableWrittenOff {
            market: market.key(),
            series: ctx.accounts.series.key(),
            receivable: rcv.key(),
            line: line.key(),
            group: group.key(),
            written_off_amount: unpaid,
            authority: ctx.accounts.authority.key(),
            ts: Clock::get()?.unix_timestamp,
        });
        Ok(())
    }
}

// ═════════════════════════════ helpers ═════════════════════════════

/// floor(a * b / d), u128 중간 연산
pub fn mul_div_floor(a: u64, b: u64, d: u64) -> Result<u64> {
    require!(d > 0, ErrorCode::MathOverflow);
    let v = (a as u128)
        .checked_mul(b as u128)
        .ok_or(ErrorCode::MathOverflow)?
        .checked_div(d as u128)
        .ok_or(ErrorCode::MathOverflow)?;
    u64::try_from(v).map_err(|_| error!(ErrorCode::MathOverflow))
}

// ═════════════════════════════ accounts ═════════════════════════════

#[derive(Accounts)]
#[instruction(seed_tag: String)]
pub struct InitMarket<'info> {
    #[account(mut)]
    pub operator: Signer<'info>,

    #[account(
        init,
        payer = operator,
        space = 8 + Market::INIT_SPACE,
        seeds = [b"market", operator.key().as_ref(), seed_tag.as_bytes()],
        bump,
    )]
    pub market: Box<Account<'info, Market>>,

    /// 무확장 Token-2022 dKRW (핸들러에서 owner/data_len 재검증)
    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    /// operator 소유 dKRW 토큰 계정 (mint 일치는 핸들러에서 InvalidMint)
    #[account(token::authority = operator)]
    pub operator_treasury: Box<InterfaceAccount<'info, TokenAccount>>,

    /// CHECK: 역할 키 기록 전용 (서명 불필요, 중복 검사는 핸들러)
    pub auctioneer: UncheckedAccount<'info>,
    /// CHECK: 역할 키 기록 전용 (서명 불필요, 중복 검사는 핸들러)
    pub liquidator: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(group_id: u32)]
pub struct OpenGroup<'info> {
    #[account(mut)]
    pub operator: Signer<'info>,

    #[account(
        has_one = operator,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        init,
        payer = operator,
        space = 8 + CreditGroup::INIT_SPACE,
        seeds = [b"group", market.key().as_ref(), &group_id.to_le_bytes()],
        bump,
    )]
    pub group: Box<Account<'info, CreditGroup>>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct OpenLine<'info> {
    #[account(mut)]
    pub operator: Signer<'info>,

    #[account(
        has_one = operator,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        seeds = [b"group", group.market.as_ref(), &group.group_id.to_le_bytes()],
        bump = group.bump,
    )]
    pub group: Box<Account<'info, CreditGroup>>,

    /// CHECK: 중도매인 지갑 주소 (서명 불필요, 역할 중복은 핸들러에서 DuplicateRoleKey)
    pub buyer: UncheckedAccount<'info>,

    #[account(
        init,
        payer = operator,
        space = 8 + CreditLine::INIT_SPACE,
        seeds = [b"line", market.key().as_ref(), buyer.key().as_ref()],
        bump,
    )]
    pub line: Box<Account<'info, CreditLine>>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(series_id: u32)]
pub struct OpenSeries<'info> {
    #[account(mut)]
    pub operator: Signer<'info>,

    #[account(
        has_one = operator,
        has_one = settlement_mint @ ErrorCode::InvalidMint,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        init,
        payer = operator,
        space = 8 + Series::INIT_SPACE,
        seeds = [b"series", market.key().as_ref(), &series_id.to_le_bytes()],
        bump,
    )]
    pub series: Box<Account<'info, Series>>,

    #[account(
        mint::token_program = token_program,
    )]
    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        init,
        payer = operator,
        seeds = [b"senior_mint", series.key().as_ref()],
        bump,
        mint::decimals = TOKEN_DECIMALS,
        mint::authority = series,
        mint::freeze_authority = series,
        mint::token_program = token_program,
    )]
    pub senior_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(
        init,
        payer = operator,
        seeds = [b"vault", series.key().as_ref()],
        bump,
        token::mint = settlement_mint,
        token::authority = series,
        token::token_program = token_program,
    )]
    pub vault: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Program<'info, Token2022>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct DepositJunior<'info> {
    pub operator: Signer<'info>,

    #[account(
        has_one = operator,
        has_one = operator_treasury,
        has_one = settlement_mint @ ErrorCode::InvalidMint,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.vault)]
    pub vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut)]
    pub operator_treasury: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Program<'info, Token2022>,
}

#[derive(Accounts)]
pub struct SubscribeSenior<'info> {
    pub investor: Signer<'info>,

    #[account(
        has_one = settlement_mint @ ErrorCode::InvalidMint,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.senior_mint)]
    pub senior_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.vault)]
    pub vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut, token::mint = settlement_mint)]
    pub investor_dkrw: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        token::mint = senior_mint,
        token::authority = investor,
    )]
    pub investor_senior: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Program<'info, Token2022>,
}

#[derive(Accounts)]
pub struct ActivateSeries<'info> {
    pub operator: Signer<'info>,

    #[account(
        has_one = operator,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,
}

#[derive(Accounts)]
#[instruction(lot_id: u32)]
pub struct RecordSale<'info> {
    /// 위판 경매사 (receivable rent payer). 일치 검증은 핸들러(AuctioneerMismatch)
    #[account(mut)]
    pub auctioneer: Signer<'info>,

    /// 중도매인. 일치 검증은 핸들러(BuyerMismatch)
    pub buyer: Signer<'info>,

    #[account(
        mut,
        has_one = operator_treasury,
        has_one = settlement_mint @ ErrorCode::InvalidMint,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"group", market.key().as_ref(), &group.group_id.to_le_bytes()],
        bump = group.bump,
    )]
    pub group: Box<Account<'info, CreditGroup>>,

    #[account(
        mut,
        seeds = [b"line", market.key().as_ref(), line.buyer.as_ref()],
        bump = line.bump,
    )]
    pub line: Box<Account<'info, CreditLine>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    #[account(
        init,
        payer = auctioneer,
        space = 8 + Receivable::INIT_SPACE,
        seeds = [b"receivable", series.key().as_ref(), &lot_id.to_le_bytes()],
        bump,
    )]
    pub receivable: Box<Account<'info, Receivable>>,

    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.vault)]
    pub vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut)]
    pub operator_treasury: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Program<'info, Token2022>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Repay<'info> {
    pub buyer: Signer<'info>,

    #[account(
        mut,
        has_one = settlement_mint @ ErrorCode::InvalidMint,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    #[account(
        mut,
        seeds = [b"receivable", series.key().as_ref(), &receivable.lot_id.to_le_bytes()],
        bump = receivable.bump,
    )]
    pub receivable: Box<Account<'info, Receivable>>,

    #[account(
        mut,
        address = receivable.line,
        seeds = [b"line", market.key().as_ref(), line.buyer.as_ref()],
        bump = line.bump,
    )]
    pub line: Box<Account<'info, CreditLine>>,

    #[account(
        mut,
        address = line.group @ ErrorCode::InvalidGroup,
        seeds = [b"group", market.key().as_ref(), &group.group_id.to_le_bytes()],
        bump = group.bump,
    )]
    pub group: Box<Account<'info, CreditGroup>>,

    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.vault)]
    pub vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut, token::mint = settlement_mint)]
    pub buyer_dkrw: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Program<'info, Token2022>,
}

#[derive(Accounts)]
pub struct MarkDefault<'info> {
    pub liquidator: Signer<'info>,

    #[account(
        has_one = liquidator,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    #[account(
        mut,
        seeds = [b"receivable", series.key().as_ref(), &receivable.lot_id.to_le_bytes()],
        bump = receivable.bump,
    )]
    pub receivable: Box<Account<'info, Receivable>>,

    #[account(
        mut,
        address = receivable.line,
        seeds = [b"line", market.key().as_ref(), line.buyer.as_ref()],
        bump = line.bump,
    )]
    pub line: Box<Account<'info, CreditLine>>,
}

#[derive(Accounts)]
pub struct OverrideLimit<'info> {
    pub operator: Signer<'info>,

    #[account(
        has_one = operator,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"line", market.key().as_ref(), line.buyer.as_ref()],
        bump = line.bump,
    )]
    pub line: Box<Account<'info, CreditLine>>,
}

#[derive(Accounts)]
pub struct SettleSeries<'info> {
    /// operator 또는 liquidator
    #[account(
        constraint = authority.key() == market.operator || authority.key() == market.liquidator
    )]
    pub authority: Signer<'info>,

    #[account(
        has_one = operator_treasury,
        has_one = settlement_mint @ ErrorCode::InvalidMint,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.vault)]
    pub vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut)]
    pub operator_treasury: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Program<'info, Token2022>,
}

#[derive(Accounts)]
pub struct RedeemSenior<'info> {
    pub investor: Signer<'info>,

    #[account(
        has_one = settlement_mint @ ErrorCode::InvalidMint,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        mut,
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    pub settlement_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.senior_mint)]
    pub senior_mint: Box<InterfaceAccount<'info, Mint>>,

    #[account(mut, address = series.vault)]
    pub vault: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut, token::mint = senior_mint)]
    pub investor_senior: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut, token::mint = settlement_mint)]
    pub investor_dkrw: Box<InterfaceAccount<'info, TokenAccount>>,

    pub token_program: Program<'info, Token2022>,
}

#[derive(Accounts)]
pub struct WriteOffReceivable<'info> {
    /// operator 또는 liquidator
    #[account(
        constraint = authority.key() == market.operator || authority.key() == market.liquidator
    )]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [b"market", market.operator.as_ref(), market.seed_tag.as_bytes()],
        bump = market.bump,
    )]
    pub market: Box<Account<'info, Market>>,

    #[account(
        seeds = [b"series", market.key().as_ref(), &series.series_id.to_le_bytes()],
        bump = series.bump,
    )]
    pub series: Box<Account<'info, Series>>,

    #[account(
        mut,
        has_one = series,
        has_one = line,
        seeds = [b"receivable", series.key().as_ref(), &receivable.lot_id.to_le_bytes()],
        bump = receivable.bump,
    )]
    pub receivable: Box<Account<'info, Receivable>>,

    #[account(
        mut,
        has_one = market,
        has_one = group @ ErrorCode::InvalidGroup,
        seeds = [b"line", market.key().as_ref(), line.buyer.as_ref()],
        bump = line.bump,
    )]
    pub line: Box<Account<'info, CreditLine>>,

    #[account(
        mut,
        has_one = market,
        seeds = [b"group", market.key().as_ref(), &group.group_id.to_le_bytes()],
        bump = group.bump,
    )]
    pub group: Box<Account<'info, CreditGroup>>,
}

// ═════════════════════════════ state ═════════════════════════════

#[account]
#[derive(InitSpace)]
pub struct Market {
    pub operator: Pubkey,
    pub operator_treasury: Pubkey,
    pub auctioneer: Pubkey,
    pub liquidator: Pubkey,
    pub settlement_mint: Pubkey,
    pub total_limit: u64,
    pub total_exposure: u64,
    pub max_line_cap: u64,
    #[max_len(32)]
    pub seed_tag: String,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CreditGroup {
    pub market: Pubkey,
    pub group_id: u32,
    pub limit: u64,
    pub exposure: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct CreditLine {
    pub market: Pubkey,
    pub buyer: Pubkey,
    pub group: Pubkey,
    pub limit: u64,
    pub exposure: u64,
    pub state: LineState,
    pub override_expiry: i64,
    pub base_limit: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Series {
    pub market: Pubkey,
    pub series_id: u32,
    pub state: SeriesState,
    pub tenor_secs: i64,
    pub grace_secs: i64,
    pub activated_ts: i64,
    pub due_ts: i64,
    pub sale_cutoff_ts: i64,
    pub disc_bps: u16,
    pub coupon_bps: u16,
    pub min_sub_bps: u16,
    pub senior_mint: Pubkey,
    pub vault: Pubkey,
    /// J
    pub junior_deposited: u64,
    /// S
    pub senior_subscribed: u64,
    /// A
    pub total_advanced: u64,
    /// R
    pub total_repaid: u64,
    pub committed_advance: u64,
    pub open_count: u32,
    pub coupon_cap: u64,
    pub senior_pool_total: u64,
    pub senior_pool_rem: u64,
    pub junior_payout: u64,
    pub junior_loss: u64,
    pub senior_shortfall: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Receivable {
    pub series: Pubkey,
    pub lot_id: u32,
    pub buyer: Pubkey,
    pub line: Pubkey,
    /// F
    pub face_amount: u64,
    /// adv = F - fee
    pub advance_amount: u64,
    /// fee = floor(F * disc_bps / 10000)
    pub fee_amount: u64,
    pub paid: u64,
    pub status: ReceivableStatus,
    pub species_code: u16,
    pub weight_kg: u32,
    pub unit_price: u32,
    pub created_ts: i64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum LineState {
    Active,
    Frozen,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum SeriesState {
    Funding,
    Active,
    Settled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum ReceivableStatus {
    Open,
    Repaid,
    Defaulted,
    WrittenOff,
}

// ═════════════════════════════ events ═════════════════════════════

#[event]
pub struct MarketInitialized {
    pub market: Pubkey,
    pub operator: Pubkey,
    pub auctioneer: Pubkey,
    pub liquidator: Pubkey,
    pub settlement_mint: Pubkey,
    pub operator_treasury: Pubkey,
    pub total_limit: u64,
    pub max_line_cap: u64,
    pub seed_tag: String,
}

#[event]
pub struct GroupOpened {
    pub market: Pubkey,
    pub group: Pubkey,
    pub group_id: u32,
    pub limit: u64,
}

#[event]
pub struct LineOpened {
    pub market: Pubkey,
    pub line: Pubkey,
    pub buyer: Pubkey,
    pub group: Pubkey,
    pub limit: u64,
}

#[event]
pub struct SeriesOpened {
    pub market: Pubkey,
    pub series: Pubkey,
    pub series_id: u32,
    pub senior_mint: Pubkey,
    pub vault: Pubkey,
    pub tenor_secs: i64,
    pub grace_secs: i64,
    pub disc_bps: u16,
    pub coupon_bps: u16,
    pub min_sub_bps: u16,
}

#[event]
pub struct JuniorDeposited {
    pub series: Pubkey,
    pub amount: u64,
    pub junior_deposited: u64,
}

#[event]
pub struct SeniorSubscribed {
    pub series: Pubkey,
    pub investor: Pubkey,
    pub amount: u64,
    pub senior_subscribed: u64,
}

#[event]
pub struct SeriesActivated {
    pub series: Pubkey,
    pub activated_ts: i64,
    pub due_ts: i64,
    pub sale_cutoff_ts: i64,
    pub junior_deposited: u64,
    pub senior_subscribed: u64,
    pub coupon_cap: u64,
}

#[event]
pub struct SaleRecorded {
    pub series: Pubkey,
    pub receivable: Pubkey,
    pub lot_id: u32,
    pub buyer: Pubkey,
    pub line: Pubkey,
    pub face_amount: u64,
    pub advance_amount: u64,
    pub fee_amount: u64,
    pub species_code: u16,
    pub weight_kg: u32,
    pub unit_price: u32,
    pub line_exposure: u64,
    pub group_exposure: u64,
    pub market_exposure: u64,
    pub ts: i64,
}

#[event]
pub struct RepaymentMade {
    pub series: Pubkey,
    pub receivable: Pubkey,
    pub buyer: Pubkey,
    pub amount: u64,
    pub paid_total: u64,
    pub status: ReceivableStatus,
    pub total_repaid: u64,
}

#[event]
pub struct ReceivableDefaulted {
    pub series: Pubkey,
    pub receivable: Pubkey,
    pub buyer: Pubkey,
    pub line: Pubkey,
    pub face_amount: u64,
    pub paid: u64,
    pub outstanding: u64,
    pub ts: i64,
}

#[event]
pub struct LimitOverridden {
    pub market: Pubkey,
    pub line: Pubkey,
    pub buyer: Pubkey,
    pub old_limit: u64,
    pub new_limit: u64,
    pub expiry_ts: i64,
    pub reason_hash: [u8; 32],
    pub operator: Pubkey,
    pub ts: i64,
}

#[event]
pub struct SeriesSettled {
    pub series: Pubkey,
    pub settled_by: Pubkey,
    pub cash: u64,
    pub senior_pool: u64,
    pub junior_pool: u64,
    pub junior_loss: u64,
    pub senior_shortfall: u64,
    pub coupon_cap: u64,
    pub ts: i64,
}

#[event]
pub struct SeniorRedeemed {
    pub series: Pubkey,
    pub investor: Pubkey,
    pub burned: u64,
    pub paid: u64,
    pub supply_before: u64,
    pub senior_pool_rem: u64,
}

#[event]
pub struct ReceivableWrittenOff {
    pub market: Pubkey,
    pub series: Pubkey,
    pub receivable: Pubkey,
    pub line: Pubkey,
    pub group: Pubkey,
    pub written_off_amount: u64,
    pub authority: Pubkey,
    pub ts: i64,
}

// ═════════════════════════════ errors (IDL 순서 고정: 6000~6025) ═════════════════════════════

#[error_code]
pub enum ErrorCode {
    #[msg("Line limit exceeded")]
    LineLimitExceeded, // 6000
    #[msg("Group limit exceeded")]
    GroupLimitExceeded, // 6001
    #[msg("Market total limit exceeded")]
    MarketLimitExceeded, // 6002
    #[msg("Buyer signer does not match credit line / receivable buyer")]
    BuyerMismatch, // 6003
    #[msg("Auctioneer signer does not match market auctioneer")]
    AuctioneerMismatch, // 6004
    #[msg("Credit line is frozen")]
    LineFrozen, // 6005
    #[msg("Series is not settled")]
    SeriesNotSettled, // 6006
    #[msg("Receivable is not yet defaultable (due + grace not passed)")]
    NotYetDefaultable, // 6007
    #[msg("Series is not yet mature")]
    NotYetMature, // 6008
    #[msg("Invalid settlement mint (must be extension-free Token-2022, 82 bytes, 6 decimals)")]
    InvalidMint, // 6009
    #[msg("Repay amount exceeds outstanding")]
    RepayExceedsOutstanding, // 6010
    #[msg("Series advance capacity (J + S) exceeded")]
    SeriesCapacityExceeded, // 6011
    #[msg("Series already settled")]
    AlreadySettled, // 6012
    #[msg("Receivables still open")]
    ReceivablesOpen, // 6013
    #[msg("Series is not in Funding phase")]
    NotFundingPhase, // 6014
    #[msg("Series is not Active")]
    SeriesNotActive, // 6015
    #[msg("Series is settled")]
    SeriesSettled, // 6016
    #[msg("Vault balance below accounting cash (J + S - A + R)")]
    VaultInvariant, // 6017
    #[msg("Insufficient junior subordination")]
    InsufficientSubordination, // 6018
    #[msg("Duplicate / forbidden role key")]
    DuplicateRoleKey, // 6019
    #[msg("Limit exceeds market max line cap (or invalid override)")]
    OverrideCapExceeded, // 6020
    #[msg("Sale cutoff passed")]
    SaleCutoffPassed, // 6021
    #[msg("Receivable is not open")]
    NotOpenReceivable, // 6022
    #[msg("Amount must be greater than zero")]
    ZeroAmount, // 6023
    #[msg("Math overflow / invalid parameter")]
    MathOverflow, // 6024
    #[msg("Invalid credit group")]
    InvalidGroup, // 6025
}
