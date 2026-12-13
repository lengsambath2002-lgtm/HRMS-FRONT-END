'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Input,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow
} from '@nextui-org/react';
import { ListSkeleton } from '@/components/ui/skeletons';
import toast from 'react-hot-toast';
import {
  Company,
  PlatformAdmin,
  addPlatformAdmin,
  errorMessage,
  listPlatformAdmins,
  removePlatformAdmin
} from '@/features/employees/api/management';

const fmt = (d?: string) => (d ? new Date(d).toLocaleString() : 'Never');

/** Who can manage every company on CO-HR. Stored in the app, not in configuration. */
export default function PlatformAdmins({
  companies
}: {
  companies: Company[];
}) {
  const [admins, setAdmins] = useState<PlatformAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [orgId, setOrgId] = useState('');
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listPlatformAdmins();
      setAdmins(res.data?.payload || []);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not load platform admins.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    if (!orgId || !userId.trim())
      return toast.error('Choose a company and enter the login ID.');
    setBusy(true);
    try {
      await addPlatformAdmin(orgId, userId.trim());
      toast.success(`${userId.trim()} is now a platform admin`);
      setUserId('');
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not add the platform admin.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: PlatformAdmin) => {
    if (
      !(await confirmAction(
        `Remove platform admin rights from ${a.fullName || a.userId}?`
      ))
    )
      return;
    setBusy(true);
    try {
      await removePlatformAdmin(a.orgId, a.userId);
      toast.success('Platform admin removed');
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not remove the platform admin.'));
    } finally {
      setBusy(false);
    }
  };

  const active = companies.filter((c) => c.status === 'ACTIVE');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-gray-200 p-4">
        <Select
          className="max-w-xs"
          size="sm"
          label="Company"
          selectedKeys={orgId ? [orgId] : []}
          onChange={(e) => setOrgId(e.target.value)}
        >
          {active.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </Select>
        <Input
          className="max-w-xs"
          size="sm"
          label="Login ID"
          value={userId}
          onValueChange={setUserId}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button
          color="primary"
          className="bg-[#596AF4] text-white"
          isLoading={busy}
          onPress={add}
        >
          Add platform admin
        </Button>
      </div>

      {loading && admins.length === 0 ? (
        <ListSkeleton rows={3} columns={5} />
      ) : (
        <Table aria-label="Platform admins" removeWrapper isStriped>
          <TableHeader>
            <TableColumn>NAME</TableColumn>
            <TableColumn>LOGIN ID</TableColumn>
            <TableColumn>COMPANY</TableColumn>
            <TableColumn>LAST SIGN-IN</TableColumn>
            <TableColumn align="end"> </TableColumn>
          </TableHeader>
          <TableBody
            isLoading={loading}
            emptyContent={loading ? ' ' : 'No platform admins.'}
          >
            {admins.map((a) => (
              <TableRow key={`${a.orgId}:${a.userId}`}>
                <TableCell>
                  <div className="font-medium">
                    {a.fullName || a.userId}{' '}
                    {a.me && (
                      <span className="text-xs text-gray-500">(you)</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-500">{a.email}</div>
                </TableCell>
                <TableCell className="font-mono text-xs">{a.userId}</TableCell>
                <TableCell>{a.companyName || a.orgId}</TableCell>
                <TableCell>{fmt(a.lastLoginAt)}</TableCell>
                <TableCell>
                  <div className="flex justify-end">
                    <Button
                      size="sm"
                      color="danger"
                      variant="light"
                      isDisabled={busy || admins.length <= 1}
                      onPress={() => remove(a)}
                    >
                      Remove
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
