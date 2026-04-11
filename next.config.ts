import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true, // local blob URLs don't go through Next.js image optimization
  },
};

export default nextConfig;
