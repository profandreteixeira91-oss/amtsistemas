-- AMT Atende: chave PIX da empresa (bloco PIX do fluxo) e bucket das imagens/vídeos/arquivos que o fluxo envia.

-- ============ PIX ============
-- ConfigPix de src/lib/atendimento/pix.ts: { tipoChave, chave, nome, cidade }. O BR Code é gerado na hora pelo motor
-- (estático, direto na chave da empresa, sem gateway); o pagamento é conferido pela empresa no banco dela.
alter table public.atd_config
  add column pix jsonb
    check (
      pix is null
      or (
        jsonb_typeof(pix) = 'object'
        and pix ->> 'tipoChave' in ('cpf', 'cnpj', 'telefone', 'email', 'aleatoria')
        and length(coalesce(pix ->> 'chave', '')) between 3 and 77
        and length(coalesce(pix ->> 'nome', '')) between 2 and 60
        and length(coalesce(pix ->> 'cidade', '')) between 2 and 60
      )
    );

-- ============ MÍDIA DO FLUXO ============
-- Público para leitura por endereço: o WhatsApp (Evolution) e a API do Instagram baixam a mídia pela URL. O nome do
-- arquivo é um uuid na pasta da empresa (<empresa_id>/<uuid>.<ext>). Só o admin da empresa grava e apaga; listar a
-- pasta, só os membros. Tipos limitados (sem SVG/HTML) e 16 MB, o limite de vídeo do WhatsApp.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'atd-midia',
  'atd-midia',
  true,
  16 * 1024 * 1024,
  array[
    'image/jpeg', 'image/png', 'image/webp',
    'video/mp4', 'video/3gpp',
    'audio/mpeg', 'audio/ogg', 'audio/mp4', 'audio/aac',
    'application/pdf'
  ]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy atd_midia_membros_listam on storage.objects
  for select to authenticated
  using (
    bucket_id = 'atd-midia'
    and exists (
      select 1 from public.membros m
      where m.user_id = auth.uid() and m.ativo
        and m.empresa_id::text = (storage.foldername(objects.name))[1]
    )
  );

create policy atd_midia_admin_envia on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'atd-midia'
    and exists (
      select 1 from public.membros m
      where m.user_id = auth.uid() and m.ativo and m.role = 'admin'
        and m.empresa_id::text = (storage.foldername(objects.name))[1]
    )
  );

create policy atd_midia_admin_altera on storage.objects
  for update to authenticated
  using (
    bucket_id = 'atd-midia'
    and exists (
      select 1 from public.membros m
      where m.user_id = auth.uid() and m.ativo and m.role = 'admin'
        and m.empresa_id::text = (storage.foldername(objects.name))[1]
    )
  )
  with check (
    bucket_id = 'atd-midia'
    and exists (
      select 1 from public.membros m
      where m.user_id = auth.uid() and m.ativo and m.role = 'admin'
        and m.empresa_id::text = (storage.foldername(objects.name))[1]
    )
  );

create policy atd_midia_admin_apaga on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'atd-midia'
    and exists (
      select 1 from public.membros m
      where m.user_id = auth.uid() and m.ativo and m.role = 'admin'
        and m.empresa_id::text = (storage.foldername(objects.name))[1]
    )
  );
