import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 50: '#eef2fa', 100: '#d5def0', 700: '#14306b', 800: '#0d2250', 900: '#081836', 950: '#050f24' },
        royal: { 400: '#4a79e8', 500: '#2f5fd9', 600: '#2250c4', 700: '#1b41a0' },
        sky: { 50: '#f0f9ff', 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8' },
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Noto Sans', 'Noto Sans Arabic', 'Arial', 'sans-serif'],
        urdu: ['Noto Nastaliq Urdu', 'Jameel Noori Nastaleeq', 'Noto Naskh Arabic', 'Segoe UI', 'serif'],
      },
    },
  },
  plugins: [],
};
export default config;
