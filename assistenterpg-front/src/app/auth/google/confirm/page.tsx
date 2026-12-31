'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AuthPageShell } from '@/components/auth/AuthPageShell';
import { ErrorAlert } from '@/components/ui/ErrorAlert';
import { apiConfirmarGoogle } from '@/lib/api';
import { criarErroUsuario } from '@/lib/api/error-handler';
import type { UserErrorState } from '@/lib/types';

// Conclui o vinculo ou a Agenda com a sessao atual. Os dados chegam no
// fragmento da URL, que nao vai para servidores nem para logs.
export default function GoogleConfirmPage() {
  const [error, setError] = useState<UserErrorState | null>(null);
  const enviado = useRef(false);

  useEffect(() => {
    if (enviado.current) return;
    enviado.current = true;
    const dados = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, '', window.location.pathname);
    apiConfirmarGoogle(dados.get('code') ?? '', dados.get('state') ?? '')
      .then(({ url }) => window.location.replace(url))
      .catch((requestError) => setError(criarErroUsuario(requestError)));
  }, []);

  return (
    <AuthPageShell
      title="Conectar conta Google"
      subtitle={
        error ? 'A autorização não foi concluída' : 'Estamos concluindo a autorização'
      }
      footer={
        <Link
          href="/configuracoes"
          className="text-sm font-semibold text-app-secondary hover:text-app-secondary-hover"
        >
          Voltar para as configurações
        </Link>
      }
    >
      {error ? (
        <ErrorAlert message={error} />
      ) : (
        <p role="status" className="text-sm text-app-muted">
          Concluindo...
        </p>
      )}
    </AuthPageShell>
  );
}
