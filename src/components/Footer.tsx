import React from 'react';

export default function Footer() {
  return (
    <footer className="w-full py-8 flex flex-col items-center justify-center gap-2 mt-auto">
      <p className="text-[10px] tracking-[0.2em] font-sans font-bold uppercase" style={{ color: '#3b0239' }}>
        DESENVOLVIDO POR
      </p>
      <a 
        href="https://www.easybyzcreator.com" 
        target="_blank" 
        rel="noopener noreferrer"
        className="transition-transform hover:scale-105"
      >
        <div 
          className="h-24 w-36"
          style={{
            backgroundColor: '#3b0239',
            WebkitMaskImage: 'url(https://i.ibb.co/Xf0T4snH/patitour-2026-01-27-T112542-860.png)',
            maskImage: 'url(https://i.ibb.co/Xf0T4snH/patitour-2026-01-27-T112542-860.png)',
            WebkitMaskSize: 'contain',
            maskSize: 'contain',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
          }}
        />
      </a>
    </footer>
  );
}
