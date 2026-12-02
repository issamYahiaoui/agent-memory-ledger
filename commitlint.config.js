// These commits were pushed to `build` over the 100-character header or body-line limit before
// the check caught them; history on a shared branch is not rewritten, so exactly these are exempt.
const pushedBeforeCheck = [
  'docs(readme): rewrite the README: banner, demo, quickstart, headline number, generated numbers, how it works, comparison, limits',
  'feat(demo): record the README demo and a captioned walkthrough with Playwright, regenerated on each release',
  'ci(deploy): deploy the API as a Cloudflare Container and the inspector with OpenNext after each release, then smoke-test',
  'docs(eval): publish the measured LongMemEval_S recall from the Eval workflow',
];

export default {
  extends: ['@commitlint/config-conventional'],
  ignores: [
    /** @param {string} message */
    (message) => pushedBeforeCheck.includes(message.split('\n')[0] ?? ''),
  ],
};
