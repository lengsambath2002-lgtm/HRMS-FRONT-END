'use client';
import { listAllUsers } from '@/features/employees/api/listsAllUsers';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import { showToast } from '@/features/leave/api/leaveManage';
import { errorMessage } from '@/features/employees/api/management';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import PersonPicker from '@/features/org/components/PersonPicker';

export interface User {
  id: number;
  name: string;
  profilePhoto: string;
  department: any;
  email: string;
  loginId: string;
}

/** Changes a person's manager: picks one MANAGER_ADMIN (pre-selects the current first manager). */
export const UpdateEmplModal = ({
  isOpen,
  setIsOpen,
  selectedManagers,
  onConfirm,
  selectedUser
}: {
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  selectedManagers: User[]; // pass full user object
  onConfirm: (managers: User[]) => void;
  selectedUser?: any;
}) => {
  const { t } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [latestSelection, setLatestSelection] = useState<User | null>(null);
  const [rowsPerPage] = useState(6);
  const role = 'MANAGER_ADMIN';
  const [searchQuery, setSearchQuery] = useState('');
  const closeModal = () => {
    setIsOpen(false);
    setSearchQuery('');
    setLatestSelection(null);
    setCurrentPage(1);
    setUsers([]);
    setLoading(true);
  };

  const handleConfirm = () => {
    if (latestSelection) {
      // Add selected manager to the accumulated list in parent
      const exists = selectedManagers.find(
        (u) => u.loginId === latestSelection.loginId
      );
      const newList = exists
        ? [...selectedManagers]
        : [...selectedManagers, latestSelection];
      onConfirm(newList);
    } else {
      onConfirm([...selectedManagers]);
    }
    closeModal();
  };

  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    listAllUsers(role)
      .then((res) => {
        setUsers(res.data.payload);

        // Pre-select the first manager if any
        if (selectedUser?.managerUserDto?.managers) {
          const firstManager = res.data.payload.find(
            (u: User) =>
              u.loginId === selectedUser.managerUserDto.managers[0]?.loginId
          );
          if (firstManager) setLatestSelection(firstManager);
        } else {
          setLatestSelection(null);
        }

        setLoading(false);
      })
      .catch((err) => {
        showToast(t('empxPeople.pick.loadFailed', { msg: errorMessage(err) }));
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, selectedUser]);

  const filteredUsers = users.filter((user) =>
    user.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={closeModal}
      size="3xl"
      placement="auto"
      scrollBehavior="inside"
      classNames={{
        base: 'max-sm:m-0 max-sm:max-h-[92dvh] max-sm:rounded-b-none'
      }}
    >
      <ModalContent>
        <ModalHeader className="text-lg font-semibold">
          {t('empxPeople.pick.modifyTitle')}
        </ModalHeader>
        <ModalBody className="px-4 py-4 sm:px-6">
          <PersonPicker
            people={filteredUsers}
            loading={loading}
            query={searchQuery}
            onQueryChange={setSearchQuery}
            selectedKey={latestSelection?.loginId ?? null}
            onSelect={setLatestSelection}
            page={currentPage}
            onPageChange={setCurrentPage}
            rowsPerPage={rowsPerPage}
            listLabel={t('empxPeople.pick.people')}
            searchPlaceholder={t('empxPeople.pick.searchName')}
          />
        </ModalBody>
        <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={closeModal}>
            {t('common.cancel')}
          </Button>
          <Button onClick={handleConfirm}>
            {t('empxPeople.pick.confirm')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
