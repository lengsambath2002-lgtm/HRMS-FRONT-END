import { cn } from '@/lib/utils';
import { ChevronRightIcon } from '@radix-ui/react-icons';
import Link from 'next/link';
import { title } from 'process';
import React from 'react';

type BreadCrumbType = {
  title: string;
  link: string;
};

type BreadCrumbPropsType = {
  root?: BreadCrumbType;
  items: BreadCrumbType[];
};

export default function BreadCrumb({ root, items }: BreadCrumbPropsType) {
  const getLink = (title: string, defaultLink: string) => {
    // If the defaultLink contains query parameters, use it as-is
    if (defaultLink.includes('?')) {
      return defaultLink;
    }

    if (title === 'Attendance Management') {
      return '/admin/attms';
    }
    if (title === 'Leave Management') {
      return '/admin/leavems';
    }
    return defaultLink;
  };

  return (
    <div className="mb-4 flex items-center space-x-1 text-sm text-muted-foreground">
      {root && (
        <>
          <Link
            href={getLink(root.title, root.link)}
            className="overflow-hidden text-ellipsis whitespace-nowrap"
          >
            {root.title}
          </Link>
          {items && items.length > 0 && (
            <ChevronRightIcon className="h-4 w-4" />
          )}
        </>
      )}
      {items?.map((item: BreadCrumbType, index: number) => (
        <React.Fragment key={item.title}>
          {index > 0 && <ChevronRightIcon className="h-4 w-4" />}
          <Link
            href={getLink(item.title, item.link)}
            className={cn(
              'font-medium',
              index === items.length - 1
                ? 'pointer-events-none text-blue-600 text-foreground'
                : 'text-muted-foreground'
            )}
          >
            {item.title}
          </Link>
        </React.Fragment>
      ))}
    </div>
  );
}
