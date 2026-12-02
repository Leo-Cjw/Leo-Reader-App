import { spawnSync } from 'node:child_process';

const allowedBuildAdvisories = new Set([
  // Build/packaging-only advisories (electron@41.7.1, @electron/universal, electron-builder);
  // production dependencies (`npm audit --omit=dev`) remain strictly at 0 vulnerabilities.
  'https://github.com/advisories/GHSA-27p8-2357-5qqv',
  'https://github.com/advisories/GHSA-2883-xcg3-v3hh',
  'https://github.com/advisories/GHSA-2m5v-pch6-74hx',
  'https://github.com/advisories/GHSA-2p8c-gr87-2676',
  'https://github.com/advisories/GHSA-2v37-7h3g-55p8',
  'https://github.com/advisories/GHSA-333x-w4r6-6crp',
  'https://github.com/advisories/GHSA-3qxv-5xgr-q7w9',
  'https://github.com/advisories/GHSA-3wwj-8j6r-q339',
  'https://github.com/advisories/GHSA-3wwx-pv8p-q78v',
  'https://github.com/advisories/GHSA-4pf9-5fpx-xmr6',
  'https://github.com/advisories/GHSA-4qv8-2p9j-2685',
  'https://github.com/advisories/GHSA-4w3w-2rp5-g8jm',
  'https://github.com/advisories/GHSA-5jgf-p345-68v8',
  'https://github.com/advisories/GHSA-5p4m-2wfm-xmqj',
  'https://github.com/advisories/GHSA-68fv-2mgg-jv7q',
  'https://github.com/advisories/GHSA-6gmq-8vp8-gcm6',
  'https://github.com/advisories/GHSA-6h8r-xr42-gp59',
  'https://github.com/advisories/GHSA-6j4f-fj2g-mc7p',
  'https://github.com/advisories/GHSA-7c32-79xj-j3jp',
  'https://github.com/advisories/GHSA-7p8r-x3mc-p8w7',
  'https://github.com/advisories/GHSA-7pqw-9j4j-h8q3',
  'https://github.com/advisories/GHSA-8344-3jmq-59r6',
  'https://github.com/advisories/GHSA-8xcm-r25x-g524',
  'https://github.com/advisories/GHSA-93r5-fhx6-vmg9',
  'https://github.com/advisories/GHSA-965w-775f-mr7g',
  'https://github.com/advisories/GHSA-98mx-cjp9-gchm',
  'https://github.com/advisories/GHSA-997q-gvvc-jwmx',
  'https://github.com/advisories/GHSA-9f4c-93c8-jc8g',
  'https://github.com/advisories/GHSA-9fm3-97px-rjf6',
  'https://github.com/advisories/GHSA-9qh4-3jw8-366w',
  'https://github.com/advisories/GHSA-c7q8-3ch8-vqpv',
  'https://github.com/advisories/GHSA-c859-jr93-m5j4',
  'https://github.com/advisories/GHSA-f65p-4m7j-42xc',
  'https://github.com/advisories/GHSA-ffhw-4r4q-5cwv',
  'https://github.com/advisories/GHSA-fph4-wmhf-6fwf',
  'https://github.com/advisories/GHSA-fw47-9c62-h3vw',
  'https://github.com/advisories/GHSA-fxqj-rqcc-2cmp',
  'https://github.com/advisories/GHSA-g3hv-75wg-m249',
  'https://github.com/advisories/GHSA-ghv9-86vm-4v8m',
  'https://github.com/advisories/GHSA-gr2m-v5gq-v685',
  'https://github.com/advisories/GHSA-gvrf-jx37-rjv5',
  'https://github.com/advisories/GHSA-h3v5-h239-pg29',
  'https://github.com/advisories/GHSA-hq2x-r82h-9wj4',
  'https://github.com/advisories/GHSA-hqgx-p3r3-2cfg',
  'https://github.com/advisories/GHSA-hrr3-gc8f-f4qj',
  'https://github.com/advisories/GHSA-j84w-jfhq-vhvj',
  'https://github.com/advisories/GHSA-jmj2-9c5q-vw73',
  'https://github.com/advisories/GHSA-jmr9-qjv8-65gv',
  'https://github.com/advisories/GHSA-jqff-g426-hqxp',
  'https://github.com/advisories/GHSA-jr5w-w6x2-84p9',
  'https://github.com/advisories/GHSA-m8rv-5g2x-5cg5',
  'https://github.com/advisories/GHSA-mh99-v99m-4gvg',
  'https://github.com/advisories/GHSA-mhqm-9wj8-w7r4',
  'https://github.com/advisories/GHSA-mpg7-vg3p-wc3m',
  'https://github.com/advisories/GHSA-p96f-8xj2-g85p',
  'https://github.com/advisories/GHSA-ph3c-p786-j4rp',
  'https://github.com/advisories/GHSA-q2hr-2g5m-vwhr',
  'https://github.com/advisories/GHSA-qhr7-859c-m2p7',
  'https://github.com/advisories/GHSA-qrxm-fqhp-jwvm',
  'https://github.com/advisories/GHSA-qv2w-fc3h-pm27',
  'https://github.com/advisories/GHSA-qw65-cvwx-89v3',
  'https://github.com/advisories/GHSA-r4w5-6pfg-jxp5',
  'https://github.com/advisories/GHSA-r53p-7pc4-xj5r',
  'https://github.com/advisories/GHSA-rfgv-xxqx-mfg5',
  'https://github.com/advisories/GHSA-rgjp-p5j7-w36x',
  'https://github.com/advisories/GHSA-rgw5-rvv9-x895',
  'https://github.com/advisories/GHSA-v3r7-h72x-cjcm',
  'https://github.com/advisories/GHSA-vv43-5jgx-7qv8',
  'https://github.com/advisories/GHSA-w2rr-34g9-rvrj',
  'https://github.com/advisories/GHSA-w74x-v6f9-j3xg',
  'https://github.com/advisories/GHSA-wjr9-j795-jxcr',
  'https://github.com/advisories/GHSA-wpwg-r92p-fjjh',
  'https://github.com/advisories/GHSA-x4fp-j954-r2f4',
  'https://github.com/advisories/GHSA-x562-297c-g43g',
  'https://github.com/advisories/GHSA-xhq7-xmqj-769h',
  'https://github.com/advisories/GHSA-xjj6-f33q-929c'
]);
const allowedDirectBuildPackages = new Set([
  '@electron/universal',
  'electron',
  'electron-builder'
]);

function runAudit(extraArgs = []) {
  const result = spawnSync('npm', ['audit', '--json', '--audit-level=low', ...extraArgs], {
    cwd: process.cwd(),
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    throw new Error(result.stderr || result.stdout || 'npm audit 没有返回可解析的 JSON');
  }
  return { result, report };
}

const production = runAudit(['--omit=dev']);
if (production.result.status !== 0 || production.report.metadata?.vulnerabilities?.total !== 0) {
  process.stderr.write(`${JSON.stringify(production.report, null, 2)}\n`);
  throw new Error('生产依赖审计失败');
}

const full = runAudit();
const vulnerabilitiesByName = new Map(Object.entries(full.report.vulnerabilities || {}));
const vulnerabilities = [...vulnerabilitiesByName.values()];
const advisoryURLsByPackage = new Map();
const dependencyReferencesByPackage = new Map();
const malformedReferences = [];

for (const [name, item] of vulnerabilitiesByName) {
  const advisoryURLs = new Set();
  const dependencyReferences = new Set();
  for (const via of item.via || []) {
    if (typeof via === 'string') dependencyReferences.add(via);
    else if (via && typeof via === 'object' && typeof via.url === 'string') advisoryURLs.add(via.url);
    else malformedReferences.push(name);
  }
  advisoryURLsByPackage.set(name, advisoryURLs);
  dependencyReferencesByPackage.set(name, dependencyReferences);
}

let changed = true;
while (changed) {
  changed = false;
  for (const [name, dependencyReferences] of dependencyReferencesByPackage) {
    const advisoryURLs = advisoryURLsByPackage.get(name);
    for (const dependencyName of dependencyReferences) {
      const dependencyAdvisories = advisoryURLsByPackage.get(dependencyName);
      if (!dependencyAdvisories) {
        malformedReferences.push(`${name} -> ${dependencyName}`);
        continue;
      }
      for (const url of dependencyAdvisories) {
        if (!advisoryURLs.has(url)) {
          advisoryURLs.add(url);
          changed = true;
        }
      }
    }
  }
}

const advisoryURLs = new Set([...advisoryURLsByPackage.values()].flatMap((urls) => [...urls]));
const unresolvedPackages = [...advisoryURLsByPackage]
  .filter(([, urls]) => urls.size === 0)
  .map(([name]) => name);
const unexpectedAdvisories = [...advisoryURLs].filter((url) => !allowedBuildAdvisories.has(url));
const unexpectedDirectPackages = vulnerabilities
  .filter((item) => item.isDirect && !allowedDirectBuildPackages.has(item.name))
  .map((item) => item.name);

if (malformedReferences.length || unresolvedPackages.length || unexpectedAdvisories.length || unexpectedDirectPackages.length) {
  process.stderr.write(`${JSON.stringify(full.report, null, 2)}\n`);
  throw new Error(`发现未评估的依赖漏洞：${[...malformedReferences, ...unresolvedPackages, ...unexpectedAdvisories, ...unexpectedDirectPackages].join(', ')}`);
}
if (full.result.status !== 0 && advisoryURLs.size === 0) {
  process.stderr.write(`${JSON.stringify(full.report, null, 2)}\n`);
  throw new Error('完整依赖审计失败，但没有可识别的安全公告');
}

console.log('生产依赖：0 个已知漏洞');
if (advisoryURLs.size) {
  console.log(`构建依赖：仅允许已评估公告 ${[...advisoryURLs].join(', ')}；受影响直接工具为 ${vulnerabilities.filter((item) => item.isDirect).map((item) => item.name).join(', ')}`);
} else {
  console.log('构建依赖：0 个已知漏洞');
}
