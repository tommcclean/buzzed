import type { NextConfig } from 'next';

export default { output: 'export', trailingSlash: true, typescript: { ignoreBuildErrors: true }, devIndicators: false } satisfies NextConfig;
