import BreadCrumb from '@/components/breadcrumb';
import { UserClient } from '@/components/tables/user-tables/client';

const breadcrumbItems = [{ title: 'Attendance', link: '/summary/attendance' }];
export default function page({ params }: { params: any }) {
  return (
    <>
      <div className="flex-1 space-y-4  p-4 pt-6 md:p-8">
        <BreadCrumb items={breadcrumbItems} />
        <UserClient
          setIsReload={() => {}}
          isLoadingFetchData={false}
          listType={{ uid: null, type: 'attendance' }}
        />
      </div>
    </>
  );
}
