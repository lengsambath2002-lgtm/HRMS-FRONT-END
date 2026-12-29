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
  koreanName?: string;
  flnm?: string;
  eml?: string;
}

/** Picks one manager (MANAGER_ADMIN) and adds them to the selected list. */
export const ListManagerModal = ({
  isOpen,
  setIsOpen,
  selectedManagers,
  onConfirm
}: {
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  selectedManagers: User[];
  onConfirm: (managers: User[]) => void;
}) => {
  const { t } = useI18n();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [latestSelection, setLatestSelection] = useState<User | null>(null);
  const rowsPerPage = 6;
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
    if (!latestSelection) return;

    const exists = selectedManagers.find(
      (u) => u.loginId === latestSelection.loginId
    );

    const result = exists
      ? [...selectedManagers]
      : [...selectedManagers, latestSelection];

    onConfirm(result);
    closeModal();
  };

  useEffect(() => {
    if (!isOpen) return;

    setLoading(true);
    listAllUsers(role)
      .then((res) => {
        setUsers(res.data.payload);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [isOpen]);

  const filteredUsers = users.filter((user) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    // name, email, flnm, eml
    const name = (user.name || '').toLowerCase();
    const email = (user.email || user.eml || '').toLowerCase();
    const flnm = (user.flnm || '').toLowerCase();
    const eml = (user.eml || '').toLowerCase();
    return (
      name.includes(q) ||
      email.includes(q) ||
      flnm.includes(q) ||
      eml.includes(q)
    );
  });

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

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
          {t('empxPeople.pick.managerTitle')}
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
            listLabel={t('empxPeople.pick.managers')}
            searchPlaceholder={t('empxPeople.pick.search')}
          />
        </ModalBody>
        <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={closeModal}>
            {t('common.cancel')}
          </Button>
          <Button onClick={handleConfirm} disabled={!latestSelection}>
            {t('empxPeople.pick.confirm')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
