-- Torre: modelos de rolagem do mestre (fórmulas reutilizáveis) ficam na biblioteca.
alter table public.biblioteca drop constraint if exists biblioteca_tipo_check;
alter table public.biblioteca add constraint biblioteca_tipo_check check (tipo in (
  'termo', 'habilidade', 'classe', 'raca', 'nucleo', 'item', 'material', 'bioma',
  'criatura', 'masmorra', 'andar', 'loja', 'predefinicao', 'marca_morte', 'objetivo_modelo', 'modificador', 'rolagem'
));

-- O autor vê as próprias rolagens ocultas (a do jogador "só para o mestre"); o resto segue como antes.
drop policy if exists eventos_ler on public.eventos;
create policy eventos_ler on public.eventos for select to authenticated
  using (
    privado.eh_mestre(campanha_id)
    or (
      privado.eh_membro(campanha_id)
      and (
        visibilidade = 'publico'
        or autor_id = (select auth.uid())
        or (visibilidade = 'selecionados' and (select auth.uid()) = any (visivel_para))
      )
    )
  );
