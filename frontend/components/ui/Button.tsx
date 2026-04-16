import { ButtonHTMLAttributes, forwardRef } from 'react';
import { cn } from '@/lib/utils';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', isLoading, children, disabled, ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed select-none';

    const variants = {
      primary:
        'bg-[#e62233] text-white hover:bg-[#c01a28] focus:ring-red-400 shadow-[0_0_8px_rgba(230,34,51,0.5)] hover:shadow-[0_0_16px_rgba(230,34,51,0.7)] active:shadow-[0_0_24px_rgba(230,34,51,0.9)]',
      secondary:
        'bg-white text-gray-900 border-2 border-gray-400 hover:bg-gray-100 hover:border-gray-600 focus:ring-gray-400 shadow-sm',
      danger:
        'bg-[#e62233] text-white hover:bg-[#c01a28] focus:ring-red-500 shadow-[0_0_8px_rgba(230,34,51,0.5)] hover:shadow-[0_0_16px_rgba(230,34,51,0.7)] active:shadow-[0_0_24px_rgba(230,34,51,0.9)]',
      ghost:
        'bg-transparent text-gray-900 hover:text-gray-900 hover:bg-gray-200 focus:ring-gray-300',
      outline:
        'border-2 border-gray-400 text-gray-900 bg-white hover:bg-gray-100 hover:border-gray-600 focus:ring-gray-400',
    };

    const sizes = {
      sm: 'px-3 py-1.5 text-sm min-h-[36px]',
      md: 'px-4 py-2.5 text-sm min-h-[44px]',
      lg: 'px-6 py-3 text-base min-h-[52px]',
    };

    return (
      <button
        ref={ref}
        className={cn(base, variants[variant], sizes[size], className)}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading ? (
          <>
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Laden...
          </>
        ) : (
          children
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
export default Button;
