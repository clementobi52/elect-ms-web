'use client'

import * as React from 'react'

import { cn } from '@/lib/utils'

function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto max-md:overflow-x-visible"
    >
      <table
        data-slot="table"
        className={cn(
          'w-full caption-bottom text-sm max-md:block max-md:min-w-0 max-md:px-2 max-md:py-1',
          className,
        )}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<'thead'>) {
  return (
    <thead
      data-slot="table-header"
      className={cn('[&_tr]:border-b max-md:hidden', className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<'tbody'>) {
  return (
    <tbody
      data-slot="table-body"
      className={cn('[&_tr:last-child]:border-0 max-md:block', className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<'tfoot'>) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        'bg-muted/50 border-t font-medium [&>tr]:last:border-b-0 max-md:block',
        className,
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<'tr'>) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        'hover:bg-muted/50 data-[state=selected]:bg-muted border-b transition-colors max-md:mb-3 max-md:block max-md:rounded-lg max-md:border max-md:bg-card max-md:p-2 max-md:shadow-xs max-md:last:mb-0',
        className,
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        'text-foreground h-10 px-2 text-left align-middle font-medium whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        className,
      )}
      {...props}
    />
  )
}

type TableCellProps = React.ComponentProps<'td'> & {
  'data-label'?: string
}

function TableCell({
  className,
  colSpan,
  children,
  'data-label': dataLabel,
  ...props
}: TableCellProps) {
  const isHiddenOnMobile =
    typeof className === 'string' && /(^|\s)hidden(\s|$)/.test(className)
  const hasLabel = Boolean(dataLabel) && !colSpan && !isHiddenOnMobile

  return (
    <td
      data-slot="table-cell"
      colSpan={colSpan}
      data-label={dataLabel}
      className={cn(
        'p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        !isHiddenOnMobile &&
          (colSpan
            ? 'max-md:block max-md:w-full max-md:p-4 max-md:text-center max-md:whitespace-normal'
            : 'max-md:flex max-md:w-auto max-md:min-w-0 max-md:items-start max-md:justify-between max-md:gap-4 max-md:border-b max-md:border-border/60 max-md:py-2.5 max-md:whitespace-normal max-md:text-left max-md:last:border-b-0'),
        className,
      )}
      {...props}
    >
      {hasLabel ? (
        <span className="hidden shrink-0 pt-0.5 text-xs font-medium text-muted-foreground max-md:inline-block">
          {dataLabel}
        </span>
      ) : null}
      {!colSpan && !isHiddenOnMobile ? (
        <div
          className={cn(
            'contents min-w-0 max-w-full max-md:block max-md:flex-1',
            hasLabel && 'max-md:text-right max-md:[overflow-wrap:anywhere]',
          )}
        >
          {children}
        </div>
      ) : (
        children
      )}
    </td>
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<'caption'>) {
  return (
    <caption
      data-slot="table-caption"
      className={cn('text-muted-foreground mt-4 text-sm', className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
