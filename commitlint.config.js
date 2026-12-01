// Three headers on `build` were pushed over the 100-character limit before this check ran on
// pull requests; history on a shared branch is not rewritten, so exactly these are exempt.
const pushedBeforeCheck = [
  'docs(readme): rewrite the README: banner, demo, quickstart, headline number, generated numbers, how it works, comparison, limits',
  'feat(demo): record the README demo and a captioned walkthrough with Playwright, regenerated on each release',
  'ci(deploy): deploy the API as a Cloudflare Container and the inspector with OpenNext after each release, then smoke-test',
];

export default {
  extends: ['@commitlint/config-conventional'],
  ignores: [
    /** @param {string} message */
    (message) => pushedBeforeCheck.includes(message.split('\n')[0] ?? ''),
  ],
};
