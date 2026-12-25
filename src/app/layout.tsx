import "./globals.css";

export const metadata = {
  icons: { icon: "/icon.svg" },
  title: "LABA POS — Kasir, Produk & Laporan Usaha",
  description:
    "Aplikasi kasir, pengelolaan produk dan persediaan, pengeluaran, serta laporan laba usaha",
};

const THEME_INIT = `try{var t=localStorage.getItem('laba-theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}else{document.documentElement.dataset.theme='dark';}}catch(e){document.documentElement.dataset.theme='dark';}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
