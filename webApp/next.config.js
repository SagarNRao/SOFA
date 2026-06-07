/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow Gradio HF Space images to be served
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.hf.space' },
    ],
  },
};

module.exports = nextConfig;
