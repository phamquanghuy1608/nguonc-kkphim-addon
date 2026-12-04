export const metadata = {
  title: 'NguonC/KKPhim Addon',
  description: 'Addon gộp chung NguonC và KKPhim cho Nuvio & Stremio',
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi">
      <body style={{ margin: 0, background: '#0f172a', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>
        {children}
      </body>
    </html>
  );
}
