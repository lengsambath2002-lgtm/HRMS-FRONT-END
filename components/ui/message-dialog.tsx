'use client';

import React from 'react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface MessageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'success' | 'error';
  message: string;
  title?: string;
}

export const MessageDialog: React.FC<MessageDialogProps> = ({
  isOpen,
  onClose,
  type,
  message,
  title
}) => {
  const dialogTitle = title || (type === 'success' ? 'Success' : 'Error');

  return (
    <Dialog open={isOpen} onOpenChange={onClose} modal={true}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle className="text-left text-lg font-semibold text-gray-900 dark:text-white">
            {dialogTitle}!
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-start gap-3 px-6">
          {type === 'success' ? (
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/20">
              <svg
                className="h-5 w-5 text-green-600 dark:text-green-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
          ) : (
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/20">
              <svg
                className="h-5 w-5 text-red-600 dark:text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
          )}
          <p className="flex-1 text-sm text-gray-700 dark:text-gray-300">
            {message}
          </p>
        </div>

        <DialogFooter className="flex justify-end px-6 pb-6">
          <DialogClose asChild>
            <Button type="button" variant="secondary" className="rounded-lg">
              Close
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
