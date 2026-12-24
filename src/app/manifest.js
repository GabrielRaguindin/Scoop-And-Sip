export default function manifest() {
  return {
    name: 'Scoop and Sip',
    short_name: 'Scoop and Sip',
    start_url: '/pos', // a cached page, so the installed app can open offline
    display: 'standalone',
    background_color: '#F9F6EA',
    theme_color: '#6B4E3D',
    icons: [{ src: '/SnSlogo.jpg', sizes: 'any', type: 'image/jpeg' }],
  };
}
