import { useEffect, useState } from 'react';
import { Scissors } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafeImage({ src, alt, className = '', fallbackTitle }: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#ecece7] text-[#5c6066] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Scissors className="h-6 w-6 opacity-50" strokeWidth={1.5} />
        {fallbackTitle ? (
          <span className="mt-2 px-3 text-center text-xs font-medium text-[#5c6066]">
            {fallbackTitle}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
