import * as Dialog from '@radix-ui/react-dialog'
import * as Tabs from '@radix-ui/react-tabs'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { X } from 'lucide-react'
import { type ComponentProps, type ReactNode } from 'react'

export function cn(...args: ClassValue[]) {
  return twMerge(clsx(args))
}
const variants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-40',
  {
    variants: {
      variant: {
        default: 'bg-rose-500 text-white hover:bg-rose-600',
        outline: 'border border-[var(--line)] bg-[var(--control)] hover:bg-[var(--hover)]',
        ghost: 'hover:bg-[var(--hover)]',
        blue: 'bg-sky-600 text-white hover:bg-sky-500',
      },
      size: { default: 'h-10 px-4', icon: 'size-10', sm: 'h-8 px-3 text-xs' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)
export function Button({
  className,
  variant,
  size,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof variants>) {
  return <button className={cn(variants({ variant, size }), className)} {...props} />
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm" />
        <Dialog.Content aria-describedby={undefined} className={cn('modal', wide && 'wide')}>
          <div className="modal-title flex items-center justify-between">
            <Dialog.Title className="font-bold text-lg">{title}</Dialog.Title>
            <Dialog.Close aria-label="Tutup" className="p-2">
              <X size={20} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export const TabsRoot = Tabs.Root
export const TabsList = Tabs.List
export const TabsTrigger = Tabs.Trigger
export const TabsContent = Tabs.Content
