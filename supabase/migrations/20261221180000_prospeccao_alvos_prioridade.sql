-- Ordem da rodada pela chance de achar empresa com telefone no OpenStreetMap (medido em 21/12/2026: gráficas, comunicação
-- visual e óticas do interior de Alagoas não têm cadastro no mapa aberto; restaurantes, salões e lojas das capitais têm).
-- 1 Maceió (todos os segmentos) · 2 demais capitais do Nordeste · 3 Arapiraca e cidades grandes · 4 interior de AL nos
-- segmentos comuns · 5 interior do Nordeste nos segmentos comuns · 6 gráficas, comunicação visual e óticas do interior.
update public.prospeccao_alvos set prioridade = case
  when cidade = 'Maceió' and uf = 'AL' then 1
  when (cidade, uf) in (('Salvador','BA'),('Fortaleza','CE'),('Recife','PE'),('São Luís','MA'),('João Pessoa','PB'),('Natal','RN'),('Teresina','PI'),('Aracaju','SE')) then 2
  when (cidade, uf) in (('Arapiraca','AL'),('Feira de Santana','BA'),('Campina Grande','PB'),('Caruaru','PE'),('Jaboatão dos Guararapes','PE'),('Olinda','PE'),
    ('Petrolina','PE'),('Mossoró','RN'),('Juazeiro do Norte','CE'),('Vitória da Conquista','BA'),('Caucaia','CE'),('Imperatriz','MA'),('Camaçari','BA'),
    ('Lauro de Freitas','BA'),('Paulista','PE'),('Parnamirim','RN'),('Nossa Senhora do Socorro','SE'),('Sobral','CE'),('Maracanaú','CE')) then 3
  when categoria in ('graficas','comunicacao_visual','oticas') then 6
  when uf = 'AL' then 4
  else 5
end;
