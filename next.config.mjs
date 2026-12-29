/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    const longCache = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
    return [
      { source: "/models/:path*", headers: longCache },
      { source: "/ort/:path*", headers: longCache },
    ];
  },
};
export default nextConfig;
