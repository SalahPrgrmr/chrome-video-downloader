
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],

  manifest: {
    name: 'Video Downloader',
    description: 'Detect and download media using yt-dlp.',

    permissions: [
      'storage',
      'downloads',
      'activeTab',
      'nativeMessaging',
      'windows',
    ],

    host_permissions: ['<all_urls>'],

    options_ui: {
      page: 'options.html',
      open_in_tab: true,
    },

    action: {
      default_title: 'Video Downloader',
    },
  },
});
