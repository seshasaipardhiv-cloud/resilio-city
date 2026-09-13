import { BrowserVerificationRunner } from './browser_verification_runner.js';

async function main() {
  const report = await BrowserVerificationRunner.runPotholeVerification();
  console.log('Browser Verification Result:', JSON.stringify(report, null, 2));
}

main().catch(err => {
  console.error('Browser verification failed:', err);
  process.exit(1);
});
