'use client';
import { tx } from '@/lib/i18n/tableKm';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  ModalContent,
  ModalBody,
  ModalFooter,
  Button,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell
} from '@nextui-org/react';
import { Skeleton } from '@/components/ui/skeleton';
import Image from 'next/image';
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
import { Loader2 } from 'lucide-react';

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
        toast.error(error?.message || 'Failed to fetch managers');
        setSelectedManagers([]);
      } finally {
        setIsFetchingManagers(false);
      }
    };
    fetchManagers();
  }, [isOpen, userIdList, mode]);

  // Save managers to API
  const handleSave = async () => {
    if (!userIdList || userIdList.size === 0) {
      toast.error('No user selected');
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
      toast.error('Admin could not allowed to choose for his/her self.');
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
          response?.data?.message || 'Manager assigned successfully'
        );
      } else {
        const response1 = await updateAssignManagers(loginIds, managersPayload);
        toast.success(
          response1?.data?.message || 'Manager updated successfully'
        );
      }
      closeModal();
      // Refresh data after successful save
      if (onSuccess) {
        onSuccess();
      }
    } catch (e: any) {
      toast.error(e?.message || 'Update failed');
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
      <Modal isOpen={isOpen} onClose={closeModal} size="2xl">
        <ModalContent>
          <>
            <div className="flex items-center justify-start p-5 text-lg font-semibold">
              {mode === 'assign'
                ? 'Assign Line Manager'
                : 'Update Line Manager'}
            </div>
            <ModalBody className="py-0">
              <Table
                aria-label={tx('Selected managers')}
                className="custom-scroll sticky-header-table overflow-auto rounded-2xl border border-gray-300 shadow-sm"
              >
                <TableHeader>
                  <TableColumn>#</TableColumn>
                  <TableColumn>{tx('Name')}</TableColumn>
                  <TableColumn>
                    <div className="flex items-center justify-between">
                      Actions
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="light"
                          className="text-red-600"
                          onClick={removeAll}
                        >
                          {tx('Clear All')}
                        </Button>
                        <Button
                          size="sm"
                          variant="light"
                          onClick={() => setIsAssignModalOpen(true)}
                        >
                          {tx('Select Manager')}
                        </Button>
                      </div>
                    </div>
                  </TableColumn>
                </TableHeader>

                <TableBody>
                  {isFetchingManagers ? (
                    // manager rows while the current list loads
                    [0, 1].map((i) => (
                      <TableRow key={`loading-${i}`} aria-busy="true">
                        <TableCell>
                          <Skeleton className="h-4 w-6" />
                        </TableCell>
                        <TableCell>
                          <Skeleton className="h-4 w-40" />
                        </TableCell>
                        <TableCell>
                          <Skeleton className="h-8 w-28 rounded-lg" />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : selectedManagers.length === 0 ? (
                    <TableRow>
                      <TableCell className="text-center text-gray-500">
                        {tx('No managers assigned')}
                      </TableCell>
                      <TableCell>-</TableCell>
                      <TableCell>-</TableCell>
                    </TableRow>
                  ) : (
                    selectedManagers.map((manager: User, idx: number) => (
                      <TableRow
                        key={manager.loginId ?? idx}
                        className="cursor-pointer"
                      >
                        <TableCell>{idx + 1}</TableCell>
                        <TableCell>{manager.name ?? '-'}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => moveUp(idx)}
                              isDisabled={idx === 0}
                            >
                              ▲
                            </Button>
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => moveDown(idx)}
                              isDisabled={idx === selectedManagers.length - 1}
                            >
                              ▼
                            </Button>
                            <Button
                              size="sm"
                              color="danger"
                              variant="flat"
                              onClick={() => removeAt(idx)}
                              className="h-8 w-8"
                            >
                              ✕
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </ModalBody>

            <ModalFooter>
              <Button
                variant="bordered"
                onPress={closeModal}
                className="h-8 rounded-lg border"
              >
                {tx('Close')}
              </Button>
              <Button
                color="primary"
                onClick={handleSave}
                className="h-8 rounded-lg bg-[#596AF4] text-white"
                // isLoading={isLoading}
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Save'
                )}
              </Button>
            </ModalFooter>
          </>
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
