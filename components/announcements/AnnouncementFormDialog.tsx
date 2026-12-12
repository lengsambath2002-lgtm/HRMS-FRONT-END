'use client';

import { useState, useRef, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import {
  getAnnouncementById,
  createAnnouncement,
  updateAnnouncement,
  type CreateAnnouncementBody
} from '@/backend/announcements';
import { uploadFile, buildFileUrl } from '@/backend/files';
import { toast } from 'react-hot-toast';

function parseBool(
  value: unknown,
  fallback: unknown,
  defaultValue: boolean
): boolean {
  const v = value ?? fallback;
  if (v === true || v === 'true') return true;
  if (v === false || v === 'false') return false;
  return defaultValue;
}

function isImagePath(path: string): boolean {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext);
}

interface AnnouncementFormDialogProps {
  /** null = create mode, string = edit mode */
  id: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export default function AnnouncementFormDialog({
  id,
  open,
  onOpenChange,
  onSuccess
}: AnnouncementFormDialogProps) {
  const isEdit = id != null && id !== '';

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [isPinned, setIsPinned] = useState(false);
  const [existingPaths, setExistingPaths] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (!isEdit) {
      setTitle('');
      setContent('');
      setIsActive(true);
      setIsPinned(false);
      setExistingPaths([]);
      setNewFiles([]);
      setError(null);
      return;
    }
    setIsLoading(true);
    setError(null);
    setNewFiles([]);
    getAnnouncementById(id!)
      .then((res) => {
        const raw = res?.data?.payload ?? res?.data;
        if (!raw) return;
        setTitle((raw.title as string) || '');
        setContent((raw.content as string) || (raw.body as string) || '');
        setIsActive(parseBool(raw.isActive, (raw as any).is_active, true));
        setIsPinned(parseBool(raw.isPinned, (raw as any).is_pinned, false));
        const imageUrls = raw.attachmentsImageUrl ?? [];
        const fileUrls = raw.attachmentsFileUrl ?? [];

        // Convert URL → filename
        const imageFilenames = imageUrls.map((url: string) =>
          decodeURIComponent(url.split('/').pop() || '')
        );

        const fileFilenames = fileUrls.map((url: string) =>
          decodeURIComponent(url.split('/').pop() || '')
        );

        setExistingPaths([...imageFilenames, ...fileFilenames]);
      })
      .catch((err: any) => {
        setError(err?.message || 'Failed to load announcement');
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [open, id, isEdit]);

  const handleOpenChange = (next: boolean) => {
    if (!next) setError(null);
    onOpenChange(next);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    setNewFiles((prev) => [...prev, ...Array.from(files)]);
    setError(null);
    e.target.value = '';
  };

  const removeExistingPath = (path: string) => {
    setExistingPaths((prev) => prev.filter((p) => p !== path));
  };

  const removeNewFile = (index: number) => {
    setNewFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Title is required');
      return;
    }
    if (!content.trim()) {
      setError('Content is required');
      return;
    }
    setIsSubmitting(true);
    setError(null);
    try {
      let uploadedFilenames: string[] = [];
      let uploadedUrls: string[] = [];
      if (newFiles.length > 0) {
        for (const file of newFiles) {
          const { filename } = await uploadFile(file);
          uploadedFilenames.push(filename);
          uploadedUrls.push(buildFileUrl(filename));
        }
      }

      const toImageUrls = (paths: string[]) =>
        paths.filter((p) => isImagePath(p));
      const toFileUrls = (paths: string[]) =>
        paths.filter((p) => !isImagePath(p));

      if (isEdit) {
        const allFilenames = [...existingPaths, ...uploadedFilenames];

        const body: Partial<CreateAnnouncementBody> = {
          title: title.trim(),
          content: content.trim(),
          isActive,
          isPinned
        };

        if (allFilenames.length) {
          body.attachments = allFilenames;
        }

        await updateAnnouncement(id!, body);
      } else {
        const body: CreateAnnouncementBody = {
          title: title.trim(),
          content: content.trim(),
          isActive,
          isPinned
        };
        if (uploadedFilenames.length) body.attachments = uploadedFilenames;
        await createAnnouncement(body);
      }
      handleOpenChange(false);
      onSuccess?.();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          'Failed to update announcement'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const formIdPrefix = isEdit ? 'edit-announcement' : 'announcement';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col p-0 sm:max-w-xl">
        <DialogHeader className="border-b border-gray-100 px-6 py-4 dark:border-gray-800">
          <DialogTitle className="text-xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {isEdit ? 'Update announcement' : 'Create announcement'}
          </DialogTitle>
        </DialogHeader>

        {isEdit && isLoading ? (
          <div className="flex h-full min-h-[200px] items-center justify-center">
            <div
              className="h-6 w-6 animate-spin rounded-full border-b-2 border-blue-600"
              aria-hidden
            />
          </div>
        ) : (
          <div className="custom-scroll flex-1 overflow-y-auto px-6 py-4">
            <form
              id={`${formIdPrefix}-form`}
              onSubmit={handleSubmit}
              className="flex flex-col"
            >
              <div className="space-y-5">
                <div className="space-y-2">
                  <Label
                    htmlFor={`${formIdPrefix}-title`}
                    className="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Title
                  </Label>
                  <Input
                    id={`${formIdPrefix}-title`}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Important Company Update"
                    className="h-10 w-full rounded-lg border-gray-200 bg-gray-50/50 dark:border-gray-700 dark:bg-transparent"
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label
                    htmlFor={`${formIdPrefix}-content`}
                    className="text-sm font-medium text-gray-700 dark:text-gray-300"
                  >
                    Content
                  </Label>
                  <Textarea
                    id={`${formIdPrefix}-content`}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={
                      isEdit
                        ? 'Announcement content.'
                        : 'This is an important announcement for all employees.'
                    }
                    rows={5}
                    className="custom-scroll min-h-[120px] w-full resize-y rounded-lg border-gray-200 bg-gray-50/50 dark:border-gray-700 dark:bg-transparent"
                    required
                  />
                </div>

                <div className="flex flex-wrap items-center gap-4 dark:border-gray-800 dark:bg-gray-900/30 dark:bg-transparent">
                  <div className="flex items-center gap-2.5">
                    <Switch
                      color="success"
                      id={`${formIdPrefix}-active`}
                      checked={isActive}
                      onCheckedChange={setIsActive}
                    />
                    <Label
                      htmlFor={`${formIdPrefix}-active`}
                      className="cursor-pointer text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Active
                    </Label>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Switch
                      color="success"
                      id={`${formIdPrefix}-pinned`}
                      checked={isPinned}
                      onCheckedChange={setIsPinned}
                    />
                    <Label
                      htmlFor={`${formIdPrefix}-pinned`}
                      className="cursor-pointer text-sm font-medium text-gray-700 dark:text-gray-300"
                    >
                      Pinned
                    </Label>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Attachments
                  </Label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileSelect}
                    accept=".pdf,.jpg,.jpeg,.png,.gif,.doc,.docx"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                      className="h-9 rounded-lg border-gray-200 bg-white px-4 text-sm font-medium dark:border-gray-700 dark:bg-transparent"
                    >
                      Add files
                    </Button>
                    {isEdit &&
                      existingPaths.map((path) => (
                        <span
                          key={path}
                          className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                        >
                          {path.split('/').pop()}
                          <button
                            type="button"
                            onClick={() => removeExistingPath(path)}
                            className="rounded-full p-0.5 transition-colors hover:bg-gray-100 dark:hover:bg-gray-700"
                            aria-label="Remove"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                            >
                              <line x1="18" y1="6" x2="6" y2="18" />
                              <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>
                        </span>
                      ))}
                    {newFiles.map((file, index) => (
                      <span
                        key={`${file.name}-${index}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 shadow-sm dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
                      >
                        {file.name}
                        <button
                          type="button"
                          onClick={() => removeNewFile(index)}
                          className="rounded-full p-0.5 transition-colors hover:bg-gray-100 dark:hover:bg-gray-700"
                          aria-label="Remove"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </form>
          </div>
        )}
        <DialogFooter className="border-t border-gray-100 px-6 py-4 dark:border-gray-800">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isSubmitting}
            className="font-lg h-8 rounded-lg"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form={`${formIdPrefix}-form`}
            disabled={isSubmitting}
            className="h-8 rounded-lg bg-[#596AF4] hover:bg-[#4956d4] dark:bg-[#7B8CF7] dark:hover:bg-[#8b9af8]"
          >
            {isSubmitting
              ? isEdit
                ? 'Saving...'
                : 'Creating...'
              : isEdit
              ? 'Save'
              : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
