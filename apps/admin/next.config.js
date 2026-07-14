/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@cade/shared'],
  outputFileTracingRoot: require('path').join(__dirname, '../..'),
  output: 'standalone',
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
};

module.exports = nextConfig;
