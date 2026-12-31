### 🖥️ App desktop

Uma janela em [Tauri 2](https://tauri.app) para Windows, macOS e Linux, que abre o site publicado. A conta e os dados são os mesmos do navegador, e ela precisa de internet. Os instaladores estão na [última versão publicada](https://github.com/diegonatalo/encaixe/releases/latest).

- **Sem conexão:** mostra uma tela própria com "Tentar de novo", e reconecta sozinha quando a rede volta.
- **Links de fora:** WhatsApp, e-mail e outros sites abrem no navegador.
- **Ao fechar:** com uma ficha pela metade ou algo ainda por salvar, a janela pergunta antes, como a aba do navegador. No macOS ela ainda fecha sem perguntar.
- **Arquivos exportados:** vão para a pasta Downloads, sem substituir os que já existem.
- **Segurança:** o site não recebe acesso ao computador. A única exceção é a impressão no macOS, que só funciona pelo Tauri.

O `desktop.yml` gera os instaladores nas PRs que mexem no app desktop. Uma tag `desktop-v1.0.0` cria um rascunho de release com eles. Os instaladores não têm assinatura paga: o macOS e o Windows podem mostrar um aviso ao abrir.

Para gerar na sua máquina, instale o [Rust](https://rustup.rs) e as [dependências do Tauri](https://tauri.app/start/prerequisites/).
