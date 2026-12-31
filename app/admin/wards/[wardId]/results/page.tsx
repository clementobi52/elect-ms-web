'use client';
import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export default function WardResultsRedirect() {
  const params = useParams();
  const router = useRouter();
  const wardId = params.wardId as string;
  useEffect(() => {
    if (wardId) router.replace(`/admin/ward/${wardId}/results`);
  }, [wardId, router]);
  return null;
}
