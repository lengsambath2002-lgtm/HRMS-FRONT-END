import React from 'react';
import { Heading } from '@/components/ui/heading';
import { Separator } from '@/components/ui/separator';

const UserProfile = () => {
  return (
    <div>
      <div className="flex flex-col gap-3">
        <Heading title={`Ren Rithysak`} description={`description`} />
        <Separator />
      </div>
    </div>
  );
};

export default UserProfile;
