# REQUIREMENTS.md - Especificação do Sistema
**Projeto:** RoboCup ACEX1 - Sistema de Arbitragem (MVP)
**Objetivo:** Plataforma digital em tempo real para a gestão do torneio de robótica, focada estritamente no plano de monitoramento humano, respeitando as regras oficiais da disciplina.

## 1. Atores e Responsabilidades
*   **Admin (Organização):** Cadastra as 17 duplas [6] e gerencia o chaveamento (Classificatórias -> Semifinais -> Finais).
*   **Árbitros:** 2 árbitros por partida [7]. Utilizam o PWA Mobile para marcar pontos e penalidades.
*   **Equipes (Pilotos):** 2 membros por equipe controlando 2 robôs EV3 via tablets próprios (Android/Bluetooth) [8, 9]. (Não interagem com o nosso sistema Web).
*   **Público:** Visualiza o Telão Passivo (Leaderboard).

## 2. Regras de Negócio e Pontuação [2, 10]
A partida tem duração estrita de 6 minutos [11]. O PWA deve emitir um alerta visual/sonoro aos **3 minutos e 30 segundos** indicando que o Robô 1 está liberado da Zona A [5].

**Tabela de Pontos Fixos:**
*   Bola Laranja (Gol): +10 pts
*   Bola Prata (Caçapa prata): +20 pts
*   Bola Vermelha (Caçapa vermelha): +30 pts
*   Cubo Azul: +80 pts
*   Cubo Vermelho: +100 pts
*   Cubo Branco: +120 pts
*   Túnel Derrubado: +25 pts bônus (Ação atrelada à eliminação do robô que o derrubou) [3].

**Penalidades e Eliminações [12-14]:**
*   Queda da arena, toques indevidos ou danos propositais exigem botões rápidos de penalidade ou desclassificação no PWA.

## 3. Critérios de Desempate (Ranking Automático) [4]
O Telão deve calcular o ranking baseado na **MELHOR rodada** da equipe, e não na soma total.
1º: Maior Pontuação em uma única rodada.
2º: Menor Tempo registrado para atingir a pontuação.
3º: Maior Quantidade de objetos depositados.