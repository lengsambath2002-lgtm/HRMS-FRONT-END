'use client';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button
} from '@nextui-org/react';
import { ArrowDown2, ArrowUp2, CloseCircle, UserAdd } from 'iconsax-react';
import { Skeleton } from '@/components/ui/skeleton';
import { IconButton } from '@/components/ui/icon-button';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { toast } from 'react-hot-toast';
import {
  UpdateEmplModal,
  type User
} from '@/features/employees/components/UpdateEmplModal';
import {
  assignManagers,
  updateAssignManagers,
  getUserWithManager
} from '@/features/employees/api/userManage';
import { ListManagerModal } from '@/features/org/components/ManagerModal';

interface ApprovalModalProps {
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  userIdList: Set<string>;
  setUserIdList: any;
  mode: 'assign' | 'update';
  onSuccess?: () => void; // Callback to refresh data after successful save
}

export default function ApprovalModal({
  isOpen,
  setIsOpen,
  userIdList,
  setUserIdList,
  mode,
  onSuccess
}: ApprovalModalProps) {
  const { t } = useI18n();
  const [selectedManagers, setSelectedManagers] = useState<User[]>([]);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingManagers, setIsFetchingManagers] = useState(false);

  // Move manager up
  const moveUp = (index: number) => {
    if (index === 0) return;
    setSelectedManagers((prev) => {
      const list = [...prev];
      [list[index - 1], list[index]] = [list[index], list[index - 1]];
      return list;
    });
  };

  // Move manager down
  const moveDown = (index: number) => {
    setSelectedManagers((prev) => {
      if (index === prev.length - 1) return prev;
      const list = [...prev];
      [list[index + 1], list[index]] = [list[index], list[index + 1]];
      return list;
    });
  };

  // Remove a manager
  const removeAt = (index: number) => {
    setSelectedManagers((prev) => prev.filter((_, i) => i !== index));
  };
  // Remove all managers
  const removeAll = () => {
    setSelectedManagers([]);
  };
  // Fetch managers for selected users
  useEffect(() => {
    const fetchManagers = async () => {
      // Don't fetch if modal is closed or no users selected
      if (!isOpen || !userIdList || userIdList.size === 0) {
        setSelectedManagers([]);
        return;
      }

      try {
        setIsFetchingManagers(true);
        const loginIds = Array.from(userIdList).filter(
          (id) => id && id.trim() !== ''
        );

        // Don't make API call if no valid IDs
        if (loginIds.length === 0) {
          setSelectedManagers([]);
          setIsFetchingManagers(false);
          return;
        }
        const response = await getUserWithManager(loginIds);
        let managersData: any[] = [];
        if (response?.data?.payload && Array.isArray(response.data.payload)) {
          managersData = response.data.payload.flatMap((userItem: any) => {
            if (userItem.managers && Array.isArray(userItem.managers)) {
              return userItem.managers.map((manager: any) => ({
                ...manager,
                // Extract level from relationshipType (e.g., "manager-level-1" -> 1)
                level: manager.relationshipType
                  ? parseInt(
                      manager.relationshipType.replace('manager-level-', '')
                    ) || 0
                  : 0
              }));
            }
            return [];
          });
        } else if (response?.data) {
          // Fallback: Try other possible structures
          if (Array.isArray(response.data)) {
            managersData = response.data;
          } else if (Array.isArray(response.data.data)) {
            managersData = response.data.data;
          } else if (Array.isArray(response.data.managers)) {
            managersData = response.data.managers;
          } else if (
            response.data.managerUserDto?.managers &&
            Array.isArray(response.data.managerUserDto.managers)
          ) {
            managersData = response.data.managerUserDto.managers;
          }
        }

        // Transform the response to User[] format
        if (Array.isArray(managersData) && managersData.length > 0) {
          // Sort by level (extracted from relationshipType)
          const sortedManagers = managersData.sort((a: any, b: any) => {
            const levelA = a.level || 0;
            const levelB = b.level || 0;
            return levelA - levelB;
          });

          // Map to User format
          const mappedManagers: User[] = sortedManagers
            .map((manager: any) => {
              return {
                id: manager.managerId || manager.id || 0,
                name:
                  manager.managerName ||
                  manager.name ||
                  manager.fullName ||
                  manager.FLNM ||
                  manager.loginId ||
                  '',
                profilePhoto: manager.profilePhoto || manager.prfl_PHTG || '',
                department: manager.department || null,
                email: manager.email || manager.EML || '',
                loginId: manager.loginId || ''
              };
            })
            .filter((m: User) => m.loginId && m.loginId.trim() !== ''); // Filter out invalid entries
          // Remove duplicates by loginId
          const uniqueManagers = mappedManagers.filter(
            (manager, index, self) =>
              index === self.findIndex((m) => m.loginId === manager.loginId)
          );
          setSelectedManagers(uniqueManagers);
        } else {
          setSelectedManagers([]);
        }
      } catch (error: any) {
        toast.error(error?.message || t('empxOrgset.managersLoadFailed'));
        setSelectedManagers([]);
      } finally {
        setIsFetchingManagers(false);
      }
    };
    fetchManagers();
    // t only picks the toast text; a language change must not refetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, userIdList, mode]);

  // Save managers to API
  const handleSave = async () => {
    if (!userIdList || userIdList.size === 0) {
      toast.error(t('empxOrgset.noUserSelected'));
      return;
    }

    const loginIds = Array.from(userIdList);
    // if (selectedManagers.length === 0) {
    //   toast.error('No manager selected');
    //   return;
    // }
    // Check if any selected user is trying to assign themselves as manager
    const selfAssigned = loginIds.some((userId) =>
      selectedManagers.some((manager) => manager.loginId === userId)
    );

    if (selfAssigned) {
      toast.error(t('empxOrgset.notSelf'));
      return;
    }

    const managersPayload = selectedManagers.map((manager, index) => ({
      managerLoginId: manager.loginId,
      level: index + 1
    }));

    try {
      setIsLoading(true);
      if (mode === 'assign') {
        const response = await assignManagers(loginIds, managersPayload);
        toast.success(
          response?.data?.message || t('empxOrgset.managersAssigned')
        );
      } else {
        const response1 = await updateAssignManagers(loginIds, managersPayload);
        toast.success(
          response1?.data?.message || t('empxOrgset.managersUpdated')
        );
      }
      closeModal();
      // Refresh data after successful save
      if (onSuccess) {
        onSuccess();
      }
    } catch (e: any) {
      toast.error(e?.message || t('empxOrgset.managersSaveFailed'));
    } finally {
      setIsLoading(false);
    }
  };
  const closeModal = () => {
    setIsOpen(false);
    setSelectedManagers([]);
    setIsFetchingManagers(false);
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={closeModal}
        size="2xl"
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="text-lg font-semibold">
            {mode === 'assign'
              ? t('empxOrgset.assignTitle')
              : t('empxOrgset.updateTitle')}
          </ModalHeader>
          <ModalBody>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-foreground">
                  {t('empxOrgset.approversInOrder')}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t('empxOrgset.approversHint')}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="light"
                  color="danger"
                  className="h-10 sm:h-9"
                  isDisabled={selectedManagers.length === 0}
                  onPress={removeAll}
                >
                  {t('empxOrgset.clearAll')}
                </Button>
                <Button
                  size="sm"
                  variant="flat"
                  color="primary"
                  className="h-10 sm:h-9"
                  startContent={<UserAdd size={16} color="currentColor" />}
                  onPress={() => setIsAssignModalOpen(true)}
                >
                  {t('empxOrgset.selectManagers')}
                </Button>
              </div>
            </div>

            {isFetchingManagers ? (
              <ul className="space-y-2" aria-busy="true">
                {[0, 1].map((i) => (
                  <li
                    key={i}
                    className="flex items-center gap-3 rounded-2xl border border-border p-3"
                  >
                    <Skeleton className="h-7 w-7 rounded-full" />
                    <Skeleton className="h-4 w-40" />
                  </li>
                ))}
              </ul>
            ) : selectedManagers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                {t('empxOrgset.noManagers')}
              </p>
            ) : (
              <ol
                className="space-y-2"
                aria-label={t('empxOrgset.approversInOrder')}
              >
                {selectedManagers.map((manager: User, idx: number) => {
                  const name = manager.name || manager.loginId || '—';
                  return (
                    <li
                      key={manager.loginId ?? idx}
                      className="flex items-center gap-3 rounded-2xl border border-border bg-background py-1 pl-3 pr-1"
                    >
                      <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-primary-soft px-1 text-xs font-semibold tabular-nums text-primary-text">
                        {idx + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-medium text-foreground">
                          {name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t('empxOrgset.levelN', { n: idx + 1 })}
                          {manager.loginId ? ` · ${manager.loginId}` : ''}
                        </span>
                      </span>
                      <span className="flex shrink-0">
                        <IconButton
                          label={t('empxOrgset.moveUp', { name })}
                          icon={<ArrowUp2 size={18} color="currentColor" />}
                          disabled={idx === 0}
                          onClick={() => moveUp(idx)}
                        />
                        <IconButton
                          label={t('empxOrgset.moveDown', { name })}
                          icon={<ArrowDown2 size={18} color="currentColor" />}
                          disabled={idx === selectedManagers.length - 1}
                          onClick={() => moveDown(idx)}
                        />
                        <IconButton
                          label={t('empxOrgset.removeName', { name })}
                          variant="danger"
                          icon={<CloseCircle size={18} color="currentColor" />}
                          onClick={() => removeAt(idx)}
                        />
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </ModalBody>

          <ModalFooter>
            <Button variant="bordered" onPress={closeModal}>
              {t('org.close')}
            </Button>
            <Button color="primary" isLoading={isLoading} onPress={handleSave}>
              {t('org.save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <ListManagerModal
        isOpen={isAssignModalOpen}
        setIsOpen={setIsAssignModalOpen}
        selectedManagers={selectedManagers}
        onConfirm={(managers) => setSelectedManagers(managers)}
      />

      <UpdateEmplModal
        isOpen={isUpdateModalOpen}
        setIsOpen={setIsUpdateModalOpen}
        selectedManagers={selectedManagers}
        onConfirm={(selected: User[]) => {
          setSelectedManagers((prev) => {
            const combined = [...prev, ...selected];
            // Remove duplicates
            const unique = combined.filter(
              (v, i, a) => a.findIndex((x) => x.loginId === v.loginId) === i
            );
            return unique;
          });
        }}
      />
    </>
  );
}
