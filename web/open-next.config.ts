import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Every page reads live data at request time, so no incremental cache (and no R2 bucket) is needed.
export default defineCloudflareConfig({});
