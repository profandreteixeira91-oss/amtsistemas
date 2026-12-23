// Textos do site público usados em mais de um lugar: na página, no JSON-LD (src/lib/seo.ts) e no
// /llms.txt (src/routes/llms[.]txt.ts). Mudou aqui, muda em todos.

export type Faq = { q: string; a: string };

/* Home (amtsistemas.com.br) */

export const SERVICOS: Array<{ titulo: string; texto: string }> = [
  {
    titulo: "Sistemas White Label",
    texto:
      "Plataformas completas com a sua marca, para vender aos seus clientes ou organizar a sua operação.",
  },
  {
    titulo: "Websites",
    texto: "Sites institucionais e landing pages rápidos, responsivos e prontos para o Google.",
  },
  {
    titulo: "Softwares para Windows",
    texto: "Programas instalados no computador, com instalador próprio e atualização automática.",
  },
  {
    titulo: "Aplicativos Android e iOS",
    texto: "Apps publicados na Google Play e na App Store, integrados ao seu sistema.",
  },
  {
    titulo: "Lojas virtuais",
    texto: "E-commerce com catálogo, carrinho, frete, pagamento on-line e gestão de pedidos.",
  },
  {
    titulo: "Automações e IA",
    texto: "WhatsApp automático, cobranças, integrações e Inteligência Artificial no dia a dia.",
  },
];

export const HOME_FAQ: Faq[] = [
  {
    q: "O que é um sistema White Label?",
    a: "É um sistema desenvolvido pela AMT e entregue com a identidade da sua empresa: nome, logotipo, cores, domínio e experiência de uso. Para os seus clientes, a solução é sua.",
  },
  {
    q: "O sistema é criado para o meu negócio?",
    a: "Sim. O desenvolvimento parte dos seus processos e regras, não de um modelo fechado. Você define os módulos e as permissões no planejamento.",
  },
  {
    q: "Vocês também fazem sites e aplicativos?",
    a: "Sim. Além de sistemas, desenvolvemos sites, softwares para Windows, aplicativos Android e iOS, lojas virtuais e automações, separados ou integrados ao seu sistema.",
  },
  {
    q: "Quanto custa um projeto?",
    a: "Depende do escopo: módulos, integrações, número de usuários e nível de personalização. Depois do diagnóstico, enviamos uma proposta com escopo, prazo e investimento.",
  },
  {
    q: "Vocês cuidam da manutenção depois da entrega?",
    a: "Sim. Hospedagem, atualizações, suporte e evolução do sistema são combinados junto com o escopo, conforme a necessidade de cada cliente.",
  },
];

/* AMT OptiOne (amtsistemas.com.br/optione) */

export const OPTIONE_RECURSOS: Array<{ titulo: string; texto: string }> = [
  {
    titulo: "Vendas e PDV",
    texto:
      "Leitor de código de barras, pagamentos múltiplos com troco, sinal, crediário e orçamentos que viram venda.",
  },
  {
    titulo: "Receitas OD/OE",
    texto:
      "Esférico, cilíndrico, eixo, adição, DNP e altura, com alertas de digitação e histórico por cliente.",
  },
  {
    titulo: "Pedidos e laboratório",
    texto:
      "Quadro por etapa, do envio à entrega, com prazos, custos, ocorrências e alerta de atraso.",
  },
  {
    titulo: "Estoque e compras",
    texto:
      "Armações, lentes, lentes de contato e acessórios, com estoque mínimo, histórico e pedidos de compra.",
  },
  {
    titulo: "Financeiro",
    texto:
      "Contas a pagar e a receber, parcelas do crediário e relatórios em PDF com a identidade da ótica.",
  },
  {
    titulo: "Relacionamento",
    texto:
      "Pós-venda, revisão de receita, aniversariantes e clientes inativos, com mensagem pronta para WhatsApp.",
  },
  {
    titulo: "Documentos com a sua marca",
    texto:
      "Ordem de serviço, orçamento e comprovante em PDF com a logo da ótica, prontos para imprimir ou enviar.",
  },
  {
    titulo: "Equipe e acessos",
    texto:
      "Um login para cada pessoa e só os módulos que ela precisa. Vendas registradas por vendedor.",
  },
  {
    titulo: "Indicadores",
    texto:
      "Faturamento, lucro efetivo, ticket médio, conversão de orçamentos e produtos mais rentáveis.",
  },
];

export const OPTIONE_FAQ: Faq[] = [
  {
    q: "O teste grátis tem algum custo ou pede cartão?",
    a: "Não. São 14 dias com todos os recursos do plano escolhido, sem cartão de crédito e sem compromisso.",
  },
  {
    q: "O que acontece quando o teste termina?",
    a: "Os seus dados continuam guardados. Para seguir registrando vendas e cadastros, basta contratar um plano com a nossa equipe. Enquanto isso, o sistema fica disponível para consulta.",
  },
  {
    q: "O que é a chave de acesso?",
    a: "É um código no formato AMT-XXXX-XXXX-XXXX-XXXX, exibido ao concluir o cadastro. Cada computador da ótica pede a chave uma única vez; depois, a equipe entra só com usuário e senha. Se perder a chave, o dono gera uma nova em amtsistemas.com.br/optione/nova-chave.",
  },
  {
    q: "Em quais computadores o AMT OptiOne funciona?",
    a: "Em Windows 10 ou 11, com conexão à internet. Os dados ficam na nuvem, com cópia de segurança, e cada ótica enxerga apenas os próprios dados.",
  },
  {
    q: "Posso cadastrar a minha equipe?",
    a: "Sim. O dono cria um login para cada pessoa, escolhe os módulos que ela pode usar e a equipe entra com o código da ótica, o nome de usuário e a senha.",
  },
  {
    q: "Funciona com leitor de código de barras e impressora?",
    a: "Sim. Leitores USB ou sem fio que funcionam como teclado são compatíveis sem driver, e os documentos saem em PDF prontos para qualquer impressora.",
  },
];

/* Páginas de serviço (atendimento em todo o Brasil). Só o que a AMT já fez em produtos próprios ou de clientes. */

export type ServicoItem = { titulo: string; texto: string };

/** Como a AMT trabalha (página inicial e páginas de serviço). */
export const ETAPAS: ServicoItem[] = [
  { titulo: "Diagnóstico", texto: "Entendemos o negócio, os processos e o objetivo do projeto." },
  { titulo: "Proposta", texto: "Definimos escopo, módulos, prazo e investimento." },
  { titulo: "Desenvolvimento", texto: "Construímos e validamos com você a cada etapa." },
  { titulo: "Entrega e evolução", texto: "Publicamos, treinamos a equipe e seguimos evoluindo." },
];

/* Sistema sob medida (amtsistemas.com.br/sistema-sob-medida) */

export const SOB_MEDIDA_RESUMO =
  "Desenvolvimento de sistema sob medida para empresas de todo o Brasil: web, Windows e aplicativo, com cadastro, agenda, vendas, financeiro, estoque, app para clientes e WhatsApp integrado, feito a partir dos processos da empresa.";

export const SOB_MEDIDA_SINAIS: string[] = [
  "A operação depende de planilhas, cadernos e mensagens espalhadas.",
  "O sistema pronto que você usa obriga a empresa a trabalhar do jeito dele.",
  "A mesma informação é digitada em dois ou três lugares.",
  "Você paga por vários programas que não conversam entre si.",
  "Quer oferecer um sistema ou aplicativo aos seus clientes com a sua marca.",
];

export const SOB_MEDIDA_MODULOS: ServicoItem[] = [
  {
    titulo: "Cadastros e atendimento",
    texto:
      "Clientes, pacientes, alunos ou fornecedores, com histórico de tudo o que aconteceu com cada um.",
  },
  {
    titulo: "Agenda e turmas",
    texto: "Horários, reservas, turmas e presença, com lembrete automático para o cliente.",
  },
  {
    titulo: "Vendas e orçamentos",
    texto:
      "Orçamentos que viram venda, PDV com leitor de código de barras e documentos com a sua marca.",
  },
  {
    titulo: "Financeiro e cobranças",
    texto:
      "Contas a pagar e a receber, mensalidades, PIX, cartão e boleto, com baixa automática quando o pagamento entra.",
  },
  {
    titulo: "Estoque e compras",
    texto: "Produtos, estoque mínimo, pedidos de compra e histórico de movimentação.",
  },
  {
    titulo: "Aplicativo para os seus clientes",
    texto: "App Android, iOS ou instalável pelo navegador, ligado ao mesmo sistema da empresa.",
  },
  {
    titulo: "WhatsApp integrado",
    texto: "Lembretes, cobranças e avisos saindo sozinhos pelo número da empresa.",
  },
  {
    titulo: "Loja virtual e área do cliente",
    texto: "Catálogo, carrinho e pagamento on-line, com o cliente acompanhando pedidos e faturas.",
  },
  {
    titulo: "Documentos com a sua marca",
    texto:
      "Contratos, recibos, ordens de serviço, certificados e relatórios em PDF, prontos para enviar.",
  },
  {
    titulo: "Equipe e permissões",
    texto: "Um login para cada pessoa, só com os módulos que ela precisa usar.",
  },
  {
    titulo: "Relatórios e indicadores",
    texto:
      "Faturamento, inadimplência, ticket médio e o que mais o seu negócio precisar acompanhar.",
  },
  {
    titulo: "Integrações",
    texto:
      "Mercado Pago, Asaas, nota fiscal, cálculo de frete e outros serviços que a empresa já usa.",
  },
];

export const SOB_MEDIDA_FAQ: Faq[] = [
  {
    q: "Quanto custa um sistema sob medida?",
    a: "Depende do escopo: quantidade de módulos, integrações, plataformas (web, Windows, aplicativo) e número de usuários. Depois de uma conversa de diagnóstico, enviamos uma proposta com escopo, prazo e investimento, sem compromisso.",
  },
  {
    q: "Quanto tempo leva para ficar pronto?",
    a: "O prazo sai na proposta, conforme o escopo. Começamos pelo que resolve o problema principal e entregamos por etapas, então a primeira parte entra em uso antes do sistema inteiro ficar pronto.",
  },
  {
    q: "Vocês atendem empresas de outras cidades?",
    a: "Sim, atendemos todo o Brasil. O diagnóstico, as validações e o treinamento são feitos por videochamada e WhatsApp.",
  },
  {
    q: "Sistema sob medida ou sistema pronto: qual escolher?",
    a: "Se um sistema pronto atende bem o seu processo, ele costuma ser o caminho mais rápido. O sob medida vale quando a empresa tem um jeito próprio de trabalhar, precisa juntar vários programas em um só ou quer oferecer a solução aos clientes com a própria marca.",
  },
  {
    q: "Dá para aproveitar os dados das planilhas ou do sistema atual?",
    a: "Sim. A importação dos cadastros e do histórico pode entrar no escopo do projeto, para a equipe começar a usar o sistema novo sem redigitar tudo.",
  },
  {
    q: "Quem cuida do sistema depois da entrega?",
    a: "A AMT. Hospedagem, atualizações, suporte e novas funções são combinados junto com o escopo, e o sistema continua evoluindo com a empresa.",
  },
];

/* Automação de WhatsApp (amtsistemas.com.br/automacao-de-whatsapp) */

export const WHATSAPP_RESUMO =
  "Automação de WhatsApp para empresas de todo o Brasil: assistente virtual, lembretes, cobranças com PIX, leitura de comprovantes, follow-up de leads e caixa de entrada para a equipe, no número da própria empresa.";

export const WHATSAPP_AUTOMACOES: ServicoItem[] = [
  {
    titulo: "Assistente virtual",
    texto:
      "Responde as dúvidas mais comuns a qualquer hora, manda links e informações e passa para a equipe quando precisa de uma pessoa.",
  },
  {
    titulo: "Lembretes e confirmações",
    texto:
      "Consultas, aulas, agendamentos e vencimentos lembrados no dia certo, sem ninguém precisar mandar à mão.",
  },
  {
    titulo: "Cobrança com PIX",
    texto:
      "Lembrete de vencimento e de atraso com o PIX copia e cola na mensagem, para o cliente pagar ali mesmo.",
  },
  {
    titulo: "Leitura de comprovantes",
    texto:
      "O cliente manda o comprovante do PIX no WhatsApp e o sistema confere valor, recebedor e data antes de dar baixa.",
  },
  {
    titulo: "Follow-up de leads",
    texto:
      "Quem pediu informação e não fechou recebe uma sequência curta de mensagens, com dias de intervalo, até fechar, a equipe assumir ou pedir para parar.",
  },
  {
    titulo: "Origem de cada contato",
    texto:
      "Registra se a pessoa veio do anúncio, do site, do Instagram ou de indicação, para você saber o que traz cliente.",
  },
  {
    titulo: "Caixa de entrada da equipe",
    texto:
      "Várias pessoas atendendo o mesmo número pelo computador, com etiquetas e caixas separadas por assunto.",
  },
  {
    titulo: "Avisos do sistema",
    texto:
      "Pedido confirmado, pagamento recebido, pedido enviado: o seu sistema avisa o cliente pelo WhatsApp sozinho.",
  },
];

export const WHATSAPP_CUIDADOS: string[] = [
  "A conversa é da equipe quando ela quer: se alguém responde, o assistente para naquele contato.",
  "Ritmo controlado: as sequências esperam alguns dias entre uma mensagem e outra, para não virar incômodo.",
  "Quem responde SAIR deixa de receber os avisos que não são obrigatórios.",
  "As mensagens saem do número da empresa, com o nome e o jeito de falar dela.",
];

export const WHATSAPP_FAQ: Faq[] = [
  {
    q: "Preciso trocar de número?",
    a: "Na maioria dos casos, não. O número da empresa é conectado ao sistema, continua no celular e a equipe segue respondendo por ele, no aparelho ou pelo computador.",
  },
  {
    q: "O assistente responde com Inteligência Artificial?",
    a: "Pode responder com regras definidas por você, com Inteligência Artificial ou com os dois. Em qualquer caso, ele só fala do que foi combinado e passa para a equipe o que não souber resolver.",
  },
  {
    q: "Funciona junto com o sistema que eu já uso?",
    a: "Sim. A automação pode ler e gravar no seu sistema atual quando ele permite integração, ou vir junto com um sistema sob medida feito pela AMT.",
  },
  {
    q: "Mensagem automática não incomoda o cliente?",
    a: "Incomoda quando é demais. Por isso cada sequência tem intervalo entre as mensagens, para quando o objetivo é atingido (o cliente pagou, agendou ou fechou) ou a equipe assume a conversa, e respeita quem pede para sair.",
  },
  {
    q: "Quanto custa uma automação de WhatsApp?",
    a: "Depende do que vai ser automatizado e do volume de mensagens. Depois de entender o seu atendimento, enviamos uma proposta com escopo, prazo e investimento.",
  },
  {
    q: "Vocês atendem empresas de qualquer cidade?",
    a: "Sim, todo o Brasil. A configuração e o treinamento da equipe são feitos à distância.",
  },
];
