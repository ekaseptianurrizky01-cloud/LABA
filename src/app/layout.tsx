import "./globals.css";

export const metadata = {
  icons: { icon: "/icon.svg" },
  title: "LABA POS — Kasir Pintar UMKM & Input Stok Foto Nota AI",
  description:
    "Platform POS multi-usaha untuk retail, kuliner, dan jasa. Dilengkapi pencatatan transaksi, pembacaan foto nota supplier otomatis berbasis AI, laporan laba kotor, dan paket langganan fleksibel.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" data-theme="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
        />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('laba-theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}}catch(e){}",
          }}
        />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
