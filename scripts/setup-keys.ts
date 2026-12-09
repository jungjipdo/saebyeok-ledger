/**
 * 8개 역할 키 생성 → keys/<role>.json (비밀키, .gitignore 대상)
 * 공개키만 data/roles.public.json 에 기록.
 *
 * 사용: npx tsx scripts/setup-keys.ts [--force]
 *  - 기존 키 파일은 덮어쓰지 않는다 (--force 시에만 재생성).
 *  - 비밀키는 콘솔에 절대 출력하지 않는다.
 */
import * as fs from "fs";
import * as path from "path";
import { Keypair } from "@solana/web3.js";
import { DATA_DIR, KEYS_DIR, ROLE_NAMES, RoleName, loadKeypair, writeJson } from "../sdk/client";

const ROLE_DESC: Record<RoleName, string> = {
  deploy: "프로그램 배포 + SOL 분배 지갑",
  faucet: "dKRW(무확장 Token-2022) 민트 권한자",
  operator: "운영사 (Market operator, 후순위 출자자)",
  auctioneer: "위판 경매사 (record_sale 공동서명)",
  liquidator: "연체 처리/정산 권한자",
  buyerA: "중도매인 A",
  buyerB: "중도매인 B",
  investor: "선순위 투자자 (srToken)",
};

function main() {
  const force = process.argv.includes("--force");
  fs.mkdirSync(KEYS_DIR, { recursive: true, mode: 0o700 });

  const roles: Record<string, { publicKey: string; description: string }> = {};
  for (const role of ROLE_NAMES) {
    const file = path.join(KEYS_DIR, `${role}.json`);
    let kp: Keypair;
    if (fs.existsSync(file) && !force) {
      kp = loadKeypair(file);
      console.log(`= ${role.padEnd(10)} ${kp.publicKey.toBase58()} (existing)`);
    } else {
      kp = Keypair.generate();
      fs.writeFileSync(file, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
      console.log(`+ ${role.padEnd(10)} ${kp.publicKey.toBase58()} (generated)`);
    }
    roles[role] = { publicKey: kp.publicKey.toBase58(), description: ROLE_DESC[role] };
  }

  // 역할 키 중복 방지 (온체인 DuplicateRoleKey 와 동일 취지)
  const uniq = new Set(Object.values(roles).map((r) => r.publicKey));
  if (uniq.size !== ROLE_NAMES.length) throw new Error("duplicate role public keys detected");

  const out = path.join(DATA_DIR, "roles.public.json");
  writeJson(out, { cluster: "devnet", generatedAt: new Date().toISOString(), roles });
  console.log(`\n공개키 기록: ${path.relative(process.cwd(), out)}`);
  console.log(`다음 단계: devnet SOL을 deploy 지갑(${roles.deploy.publicKey})에 충전 (프로그램 배포 ~3 SOL + 역할 분배 ~1.5 SOL)`);
}

main();
