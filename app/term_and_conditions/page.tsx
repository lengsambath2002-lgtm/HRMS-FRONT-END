'use client';

import React from 'react';
import { Button } from '@/components/ui/button';

export default function TermsAndConditionsPage() {
  // this page has no top bar, which sets the tab title elsewhere
  React.useEffect(() => {
    document.title = 'Terms and Conditions · E-HRMS';
  }, []);
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Main Content */}
      <div className="flex min-h-screen items-center justify-center py-8">
        <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-md bg-white p-8 shadow-lg">
            <div className="mb-8">
              <h1 className="mb-4 text-2xl font-bold text-gray-800">
                Terms Privacy Policy
              </h1>
            </div>

            <div className="space-y-8 text-gray-700">
              <section>
                <h2 className="mb-4 text-xl font-semibold text-gray-800">
                  1. Data Collection
                </h2>
                <p className="leading-relaxed">
                  When you sign up, we use your employee ID to check against the
                  Employee API. If a match is found, we copy your employee
                  details (such as name, position, contact information, and
                  other relevant HR data) into our system.
                </p>
              </section>

              <section>
                <h2 className="mb-4 text-xl font-semibold text-gray-800">
                  2. Purpose of Use
                </h2>
                <p className="leading-relaxed">
                  We use this data only to create and manage your account,
                  provide HR and attendance-related services, and improve our
                  system features.
                </p>
              </section>

              <section>
                <h2 className="mb-4 text-xl font-semibold text-gray-800">
                  3. Data Sharing
                </h2>
                <p className="leading-relaxed">
                  We do not sell or share your employee data with third parties,
                  except where required by law or with your authorization of
                  employer.
                </p>
              </section>

              <section>
                <h2 className="mb-4 text-xl font-semibold text-gray-800">
                  4. Data Storage & Security
                </h2>
                <p className="leading-relaxed">
                  Your data is stored securely in our database with appropriate
                  technical and organizational safeguards.
                </p>
              </section>

              <section>
                <h2 className="mb-4 text-xl font-semibold text-gray-800">
                  5. Data Ownership
                </h2>
                <p className="leading-relaxed">
                  Your personal information remains yours (and your employer is,
                  where applicable). We only process and store it as necessary
                  to provide our services.
                </p>
              </section>

              <section>
                <h2 className="mb-4 text-xl font-semibold text-gray-800">
                  6. Your Rights
                </h2>
                <p className="leading-relaxed">
                  You may request access, correction, or deletion of your
                  personal data at any time.
                </p>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
