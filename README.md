# Scanner de MAC — Roteadores

Aplicativo web para escanear os códigos de barras dos endereços MAC e separar os aparelhos automaticamente por modelo.

## Modelos disponíveis

- EG8010H
- RB705R3
- ONU 110
- TP-LINK XC220-G3
- ZTE ZXHN H1696A

## Como usar

1. Selecione o modelo do aparelho.
2. Inicie a câmera, leia uma foto ou digite o MAC manualmente.
3. O MAC será salvo na lista do modelo escolhido.
4. Troque o modelo sempre que começar a ler outro tipo de aparelho.
5. Exporte todas as listas juntas ou apenas a lista de um modelo.

## Recursos

- Câmera traseira do celular.
- Leitura de códigos 1D e 2D usando ZXing.
- Leitura por foto como alternativa.
- Formatação automática do MAC: `00:11:22:AA:BB:CC`.
- Bloqueio global de MAC duplicado.
- Cinco listas separadas por modelo, cada uma com contador próprio.
- Modelo selecionado permanece ativo para leituras em sequência.
- Meta total configurável, inicialmente 30 aparelhos.
- Dados salvos no próprio aparelho.
- Exportação CSV geral e por modelo, compatível com Excel.
- Pode ser instalado na tela inicial como PWA.

## Importante para a câmera

O navegador só permite abrir a câmera em endereço HTTPS ou em `localhost` durante testes no computador. Abrir o `index.html` diretamente pode permitir a leitura por foto, mas a câmera ao vivo pode não funcionar.

## Publicar grátis no GitHub Pages

1. Crie um repositório no GitHub.
2. Envie todos os arquivos desta pasta para a raiz do repositório.
3. Abra **Settings > Pages**.
4. Em **Build and deployment**, selecione **Deploy from a branch**.
5. Selecione a branch `main`, pasta `/root`, e salve.
6. Abra o endereço HTTPS criado pelo GitHub.

No iPhone, abra o endereço no Safari, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.

## Testar no computador

Com Python instalado, abra um terminal nesta pasta:

```bash
python -m http.server 8000
```

Depois abra `http://localhost:8000`.
