# Kit de Submissão — App Store Connect

App Store Connect: **Encontrar Bicicleta Eletrica**

Use este arquivo para preencher o App Store Connect. As imagens atualmente em `store-kit/screenshots/` são da captura aprovada anterior; gere e revise a nova captura nativa antes de substituir os arquivos para a resposta à Guideline 4.2.

## Informações do App

- Nome no App Store Connect: `Encontrar Bicicleta Eletrica`
- Nome de exibição no iOS: `Encontrar Bicicleta Elétrica`
- Subtítulo atual no App Store Connect: (vazio)
- Categoria principal: `Navigation`
- Categoria secundária: `Travel`
- Preço: `Gratuito`
- Bundle ID: `br.com.citybikes`
- SKU: `br.comcitybikes`
- Apple ID: `6810899424`
- Copyright: `2026 <CONFERIR titular>`

## Texto promocional

Encontre a bicicleta elétrica compartilhada mais próxima, veja disponibilidade em tempo real e trace sua rota.

## Descrição

Encontrar Bicicleta Elétrica ajuda você a localizar estações e bicicletas de redes de compartilhamento ao redor do mundo.

Veja no mapa estações próximas, disponibilidade de bikes e vagas, distância, atualização em tempo real e trace rotas para retirada.

Recursos:

- Mapa interativo com 800+ redes globais.
- Disponibilidade de bicicletas, vagas e e-bikes.
- Busca por cidade ou rede.
- Filtros por estação e favoritas.
- Modos claro e escuro.
- Prévia de rota ciclável no próprio mapa, da sua localização até a estação.
- Compartilhamento de estações pela folha nativa de compartilhamento do dispositivo.

Funciona com dados públicos de CityBikes e OpenStreetMap. Requer conexão para atualizar disponibilidade e mapas.

## Palavras-chave

bicicleta,bike,compartilhada,citybikes,mapa,estacao,eletrica,mobilidade

## Novidades desta versão

- Gravação de trajetos na aba Gravar, com tempo, distância, ritmo e rota no mapa.
- Histórico de trajetos com detalhes, renomear, compartilhar e excluir.
- Os trajetos ficam somente no aparelho.

## URLs

- Suporte: `<CONFERIR — ex.: https://socialbot114-cell.github.io/encontrar-bicicleta-eletrica-site/>`
- Política de privacidade: `<CONFERIR — precisa estar publicada antes da revisão>`

## Privacidade

O app declara `NSPrivacyTracking = false` e `NSPrivacyCollectedDataTypes = []` (não coleta dados), mas usa `NSPrivacyAccessedAPICategoryUserDefaults` razão `CA92.1`. Confirme que nenhum SDK adicional coleta dados. Se usar Geolocation, declare `NSLocationWhenInUseUsageDescription` (já declarado: "usa sua localização para mostrar redes e estações próximas").

### Localização em segundo plano (somente em versões com gravação de atividades)

A gravação de trajetos pode usar localização com a tela desligada. Isso exige
`UIBackgroundModes: location` e `NSLocationAlwaysAndWhenInUseUsageDescription`,
ambos já no `Info.plist`. A revisão da App Store costuma pedir justificativa
para `Always`. Texto sugerido para as notas de revisão (em inglês):

> Activity recording lets the user record a bike route they start in the app.
> If the user locks the screen during a recording, background location keeps
> the route going. Before the first recording the app explains this and asks
> for permission; a status indicator shows while recording is active. The
> routes stay on the device and are not sent anywhere. To test, tap "Start
> activity", allow location, record for a short walk, lock the screen, then
> unlock and tap "Finish".

Pendente: testar a gravação com a tela bloqueada em iPhone real. A 1.1.0 (build 13) já foi enviada para revisão sem esse teste.

## Conformidade de exportação

Declare que o app não usa criptografia além da padrão do sistema (`ITSAppUsesNonExemptEncryption = false`).

## Classificação etária

Conteúdo de navegação, sem material sensível. Classificação esperada: 4+.

## Notas de revisão

Olá,

O Encontrar Bicicleta Elétrica é um aplicativo de navegação totalmente funcional que mostra redes de bicicletas compartilhadas no mapa.

Para testar:

1. Abra o app: o mapa de redes e a busca ficam disponíveis imediatamente.
2. Use a busca para encontrar uma cidade ou rede e toque em um pin.
3. Toque em "Use location" / "Usar localização" para autorizar localização, se desejar.
4. Em uma estação, confira a disponibilidade atual, toque em "Plan route" para ver a rota no mapa ou use o botão de compartilhar.
5. Alterne o tema claro/escuro pela navegação inferior.

Não é necessário criar conta. A localização é opcional; conexão com a internet é necessária para carregar mapas, disponibilidade e rotas. Não há compras, anúncios nem rastreamento entre apps; os trajetos ficam no aparelho.

Obrigado.

## Screenshots

Pasta para a atualização 1.0: `store-kit/submission-1.0-screenshots/`

- Os PNGs atualmente em `store-kit/screenshots/` são históricos; o novo conjunto PT-BR é preparado separadamente para esta revisão.
- O iPad histórico é o Air 13-inch (M4), 2048×2732. Ele não corresponde ao Air 11-inch (M3) usado na revisão.
- As três capturas PT-BR nativas do iPhone 17 foram validadas pelo workflow `36213386512` e estão em `store-kit/submission-1.0-screenshots/iphone/` (1206×2622): `01-explorar-brasilia.png`, `02-estacao-bikebrasilia.png` e `03-rota-brasilia.png`.
- Os arquivos em `store-kit/submission-1.0-screenshots/ipad/` não foram alterados; este pacote inclui somente as capturas de iPhone solicitadas.

**Ordem recomendada App Store:** explorar Brasília → estação BikeBrasilia → prévia da rota. As capturas oficiais serão nativas e verificadas pelo workflow `CityBikes iOS Screenshots`; os arquivos antigos em `store-kit/screenshots/` ficam como histórico.

## Prints Android reais

Os prints Android reais são capturados separadamente via `./gradlew assembleDebug` + emulator. Use `adb exec-out screencap` ou workflow Android equivalente. A pasta `android/` gera APK em `android/app/build/outputs/apk/debug/app-debug.apk`.

## Validação local

```bash
npm ci && npm run build
npx cap sync ios && pod install --project-directory=ios/App
xcodebuild build -workspace ios/App/App.xcworkspace -scheme App -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO
python3 -c "import plistlib; plistlib.load(open('ios/App/App/Info.plist','rb')); print('Info.plist ok')"
```

## Estado da revisão anterior

- **iOS 1.0 (8), Guideline 4.2** — rejeitado em 23/09/2026 no iPad Air 11-inch (M3), por experiência percebida como web app sem funcionalidades iOS suficientes. A atualização abre diretamente no mapa, mantém a prévia de rota ciclável dentro do app e adiciona compartilhamento nativo.
- O upload TestFlight `1.0 (10)` teve envio concluído no workflow `36214421425`; o processamento no App Store Connect ainda precisa de confirmação. A submissão para revisão é feita pela API do App Store Connect (ver RELEASE.md).

## Build atual

- Marketing version: `1.1.0` (build `13`, publicada em 2026-12-26)
- Build: `${{ github.run_number }}` (auto)
- Bundle: `br.com.citybikes`
- SKU: `br.comcitybikes`
- SDK: iOS 26
