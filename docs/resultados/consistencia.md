# Consistência da busca com perguntas reformuladas

Gerado por `npm run consistencia` em 05/12/2026, 12:14:08. 18 dúvidas, cada uma escrita de três jeitos (formal, informal, palavras-chave), em `tests/avaliacao/casos-consistencia.json`. Busca como no modo "tirar dúvida": 6 trechos buscados em toda a base, ficam até 4 com score de pelo menos 0.25 (llama-text-embed-v2).

Acerto: um trecho que responde à dúvida está entre os usados (nos casos fora do tema, nenhum trecho passa do limiar). Mesmo 1º trecho: as três formulações trazem o mesmo trecho no topo. Sobreposição: média, entre os pares de formulações, de trechos em comum ÷ trechos distintos (1 = os mesmos trechos).

## Resumo

| Medida | Resultado |
|---|---|
| Acerto na formulação formal | 18/18 (100%) |
| Acerto na formulação informal | 17/18 (94%) |
| Acerto na formulação palavras-chave | 18/18 (100%) |
| Acertam nas três formulações | 17/18 (94%) |
| Resultado igual nas três (acertam ou erram juntas) | 17/18 (94%) |
| Mesmo 1º trecho nas três | 13/18 (72%) |
| Sobreposição média dos trechos usados | 0,60 |

## Por dúvida

| Dúvida | formal | informal | palavras-chave | Mesmo 1º trecho | Sobreposição |
|---|---|---|---|---|---|
| terceira-forma-normal | ✓ | ✗ | ✓ | não | 0,11 |
| tautologia | ✓ | ✓ | ✓ | sim | 0,56 |
| plano-de-contingencia | ✓ | ✓ | ✓ | sim | 0,24 |
| caminho-critico | ✓ | ✓ | ✓ | não | 0,52 |
| heranca | ✓ | ✓ | ✓ | sim | 0,60 |
| pilha | ✓ | ✓ | ✓ | sim | 0,78 |
| caixa-branca | ✓ | ✓ | ✓ | não | 1,00 |
| teste-de-regressao | ✓ | ✓ | ✓ | sim | 0,36 |
| ddos | ✓ | ✓ | ✓ | sim | 0,44 |
| dns | ✓ | ✓ | ✓ | sim | 0,50 |
| hub-switch | ✓ | ✓ | ✓ | sim | 1,00 |
| requisitos-nao-funcionais | ✓ | ✓ | ✓ | sim | 0,58 |
| busca-binaria | ✓ | ✓ | ✓ | sim | 0,58 |
| ementa-estruturas-de-dados | ✓ | ✓ | ✓ | sim | 0,44 |
| estagio | ✓ | ✓ | ✓ | não | 0,73 |
| formato-da-prova | ✓ | ✓ | ✓ | não | 0,36 |
| fora-receita | ✓ | ✓ | ✓ | sim | 1,00 |
| fora-futebol | ✓ | ✓ | ✓ | sim | 1,00 |

## Trechos de cada formulação

### terceira-forma-normal

Esperado: questao-2011-Q23

- ✓ **formal:** "O que é a terceira forma normal em banco de dados?" → ENADE 2011, questão 23 (0.40); ENADE 2014, questão 22 (0.29)
- ✗ **informal:** "3fn oq é isso" → (nenhum acima do limiar)
- ✓ **palavras-chave:** "normalização dependência transitiva tabelas" → ENADE 2011, questão 23 (0.27); ENADE 2008, questão 34 (0.26)

### tautologia

Esperado: questao-2011-Q19, questao-2014-Q35, questao-2008-Q29

- ✓ **formal:** "O que é uma tautologia na lógica proposicional?" → ENADE 2011, questão 19 (0.49)
- ✓ **informal:** "como sei se uma formula logica é sempre verdadeira" → ENADE 2011, questão 19 (0.36); ENADE 2008, questão 29 (0.30); ENADE 2014, questão 35 (0.27)
- ✓ **palavras-chave:** "tautologia tabela verdade" → ENADE 2011, questão 19 (0.34)

### plano-de-contingencia

Esperado: questao-2014-Q12

- ✓ **formal:** "Como se elabora um plano de contingência para os processos de negócio que dependem de TI?" → ENADE 2014, questão 12 (0.58); ENADE 2011, questão 13 (0.33); PPC do curso de ADS do IFSP Pirituba (0.32); ENADE 2011, questão 17 (0.32)
- ✓ **informal:** "se o sistema da empresa cair oq fazer, plano de continuidade" → ENADE 2014, questão 12 (0.29); PPC do curso de ADS do IFSP Pirituba (0.25)
- ✓ **palavras-chave:** "contingência disponibilidade TIC" → ENADE 2014, questão 12 (0.49); PPC do curso de ADS do IFSP Pirituba (0.35); PPC do curso de ADS do IFSP Pirituba (0.32); PPC do curso de ADS do IFSP Pirituba (0.32)

### caminho-critico

Esperado: questao-2011-Q26, questao-2014-Q34

- ✓ **formal:** "Como calcular o caminho crítico de um projeto de software?" → ENADE 2014, questão 34 (0.48); ENADE 2011, questão 26 (0.46); ENADE 2014, questão 9 (0.31); PPC do curso de ADS do IFSP Pirituba, disciplina Engenharia de Software (0.28)
- ✓ **informal:** "como acha o caminho critico e a folga numa rede de atividades" → ENADE 2011, questão 26 (0.41); ENADE 2014, questão 34 (0.38); ENADE 2011, questão 14 (0.29)
- ✓ **palavras-chave:** "CPM caminho crítico folga cronograma" → ENADE 2011, questão 26 (0.43); ENADE 2014, questão 34 (0.31)

### heranca

Esperado: questao-2008-Q12, questao-2011-Q21, questao-2011-Q35, questao-2008-Q32

- ✓ **formal:** "O que é herança na programação orientada a objetos?" → ENADE 2011, questão 21 (0.55); ENADE 2011, questão 35 (0.52); ENADE 2008, questão 12 (0.48); PPC do curso de ADS do IFSP Pirituba, disciplina Programação Orientada a Objetos (0.43)
- ✓ **informal:** "heranca em POO serve pra que" → ENADE 2011, questão 21 (0.53); ENADE 2008, questão 12 (0.49); ENADE 2011, questão 35 (0.42); ENADE 2011, questão 20 (0.39)
- ✓ **palavras-chave:** "herança reutilização classe pai subclasse" → ENADE 2011, questão 21 (0.52); ENADE 2008, questão 12 (0.43); ENADE 2011, questão 35 (0.30); ENADE 2008, questão 32 (0.28)

### pilha

Esperado: questao-2011-Q29, questao-2014-D04

- ✓ **formal:** "Como funcionam as operações push e pop em uma pilha?" → ENADE 2011, questão 29 (0.44); ENADE 2014, questão discursiva 4 (0.40)
- ✓ **informal:** "pilha estrutura de dados como funciona empilhar desempilhar" → ENADE 2011, questão 29 (0.58); ENADE 2014, questão discursiva 4 (0.41); PPC do curso de ADS do IFSP Pirituba, disciplina Estruturas de Dados (0.28)
- ✓ **palavras-chave:** "pilha push pop topo LIFO" → ENADE 2011, questão 29 (0.49); ENADE 2014, questão discursiva 4 (0.45)

### caixa-branca

Esperado: questao-2014-Q31, questao-2008-Q14

- ✓ **formal:** "O que é o teste de caixa branca e como se calcula a complexidade ciclomática?" → ENADE 2014, questão 31 (0.49); ENADE 2008, questão 14 (0.32)
- ✓ **informal:** "teste caixa branca x caixa preta qual a diferença" → ENADE 2008, questão 14 (0.47); ENADE 2014, questão 31 (0.44)
- ✓ **palavras-chave:** "caixa branca caminhos independentes complexidade ciclomática" → ENADE 2014, questão 31 (0.52); ENADE 2008, questão 14 (0.26)

### teste-de-regressao

Esperado: questao-2011-Q25

- ✓ **formal:** "Para que serve o teste de regressão depois de alterar um software?" → ENADE 2011, questão 25 (0.60); ENADE 2014, questão 33 (0.32); ENADE 2008, questão 36 (0.28)
- ✓ **informal:** "mudei o codigo e quebrou outra coisa, que teste pega isso" → ENADE 2011, questão 25 (0.31); ENADE 2008, questão 14 (0.27)
- ✓ **palavras-chave:** "teste de regressão defeitos alteração" → ENADE 2011, questão 25 (0.55)

### ddos

Esperado: questao-2011-Q31

- ✓ **formal:** "O que é um ataque de negação de serviço distribuído?" → ENADE 2011, questão 31 (0.52); ENADE 2014, questão 26 (0.25)
- ✓ **informal:** "ddos como funciona o ataque" → ENADE 2011, questão 31 (0.51)
- ✓ **palavras-chave:** "DDoS disponibilidade ataque negação de serviço" → ENADE 2011, questão 31 (0.56); ENADE 2011, questão 33 (0.27)

### dns

Esperado: questao-2014-Q26

- ✓ **formal:** "Como funciona o serviço de DNS na internet?" → ENADE 2014, questão 26 (0.52)
- ✓ **informal:** "pra que serve o dns" → ENADE 2014, questão 26 (0.52); ENADE 2011, questão 15 (0.30); ENADE 2014, questão 4 (0.25); ENADE 2011, questão 31 (0.25)
- ✓ **palavras-chave:** "DNS resolução de nomes cache servidor" → ENADE 2014, questão 26 (0.49)

### hub-switch

Esperado: questao-2008-Q37

- ✓ **formal:** "Qual a vantagem de trocar um hub por um switch numa rede local?" → ENADE 2008, questão 37 (0.51)
- ✓ **informal:** "hub ou switch qual melhor pra rede com muitas colisoes" → ENADE 2008, questão 37 (0.59)
- ✓ **palavras-chave:** "hub switch colisões Ethernet LAN" → ENADE 2008, questão 37 (0.61)

### requisitos-nao-funcionais

Esperado: questao-2014-Q19, questao-2014-Q25, questao-2008-Q18

- ✓ **formal:** "Quais são exemplos de requisitos não funcionais de um sistema?" → ENADE 2014, questão 25 (0.58); ENADE 2014, questão 19 (0.53); ENADE 2008, questão 18 (0.26); ENADE 2011, questão 11 (0.26)
- ✓ **informal:** "requisito nao funcional exemplo" → ENADE 2014, questão 25 (0.49); ENADE 2014, questão 19 (0.44); ENADE 2011, questão 11 (0.31); ENADE 2008, questão 17 (0.26)
- ✓ **palavras-chave:** "requisitos não funcionais qualidade desempenho usabilidade" → ENADE 2014, questão 25 (0.51); ENADE 2014, questão 19 (0.49); ENADE 2008, questão 18 (0.34)

### busca-binaria

Esperado: questao-2008-Q22

- ✓ **formal:** "Como funciona o algoritmo de busca binária em um vetor ordenado?" → ENADE 2008, questão 22 (0.58); ENADE 2008, questão 20 (0.34); ENADE 2014, questão 20 (0.34); ENADE 2014, questão 14 (0.27)
- ✓ **informal:** "busca binaria como faz" → ENADE 2008, questão 22 (0.41); ENADE 2014, questão 14 (0.29); ENADE 2014, questão 20 (0.25)
- ✓ **palavras-chave:** "busca binária vetor ordenado meio" → ENADE 2008, questão 22 (0.60); ENADE 2008, questão 20 (0.37); ENADE 2011, questão discursiva 4 (0.33); ENADE 2014, questão 14 (0.31)

### ementa-estruturas-de-dados

Esperado: disciplina-PTBEDDA

- ✓ **formal:** "Qual é a ementa da disciplina de Estruturas de Dados do curso?" → PPC do curso de ADS do IFSP Pirituba, disciplina Estruturas de Dados (0.55); PPC do curso de ADS do IFSP Pirituba, disciplina Engenharia de Dados (0.44); PPC do curso de ADS do IFSP Pirituba, disciplina Introdução a Banco de Dados (0.40); PPC do curso de ADS do IFSP Pirituba, disciplina Ciência de Dados (0.39)
- ✓ **informal:** "oq se aprende em estrutura de dados no curso" → PPC do curso de ADS do IFSP Pirituba, disciplina Estruturas de Dados (0.53); PPC do curso de ADS do IFSP Pirituba, disciplina Engenharia de Dados (0.41); PPC do curso de ADS do IFSP Pirituba, disciplina Ciência de Dados (0.40); PPC do curso de ADS do IFSP Pirituba, disciplina Introdução a Banco de Dados (0.37)
- ✓ **palavras-chave:** "ementa estruturas de dados PPC" → PPC do curso de ADS do IFSP Pirituba, disciplina Estruturas de Dados (0.28); ENADE 2014, questão 14 (0.28); PPC do curso de ADS do IFSP Pirituba (0.26)

### estagio

Esperado: 1º trecho de PPC - PLANO PEDAGÓGICO DE CURSO.pdf

- ✓ **formal:** "Como funciona o estágio supervisionado no curso de ADS?" → PPC do curso de ADS do IFSP Pirituba (0.56); PPC do curso de ADS do IFSP Pirituba (0.51); PPC do curso de ADS do IFSP Pirituba (0.49); PPC do curso de ADS do IFSP Pirituba (0.42)
- ✓ **informal:** "estagio é obrigatorio no ads?" → PPC do curso de ADS do IFSP Pirituba (0.43); PPC do curso de ADS do IFSP Pirituba (0.39); PPC do curso de ADS do IFSP Pirituba (0.37); PPC do curso de ADS do IFSP Pirituba (0.36)
- ✓ **palavras-chave:** "estágio supervisionado carga horária" → PPC do curso de ADS do IFSP Pirituba (0.47); PPC do curso de ADS do IFSP Pirituba (0.46); PPC do curso de ADS do IFSP Pirituba (0.40); PPC do curso de ADS do IFSP Pirituba (0.37)

### formato-da-prova

Esperado: 1º trecho de Portaria-inep-169-2026-04-14.pdf ou 2008_TECNOLOGIA_DESENVOLVIMENTO_SISTEMAS.pdf ou 2011_ANALISE_E_DESENVOLVIMENTO_DE_SISTEMAS.pdf ou 2014_40_tecnologia_analise_desenv_sistemas.pdf

- ✓ **formal:** "Como é organizada a prova do ENADE de Análise e Desenvolvimento de Sistemas?" → Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.53); Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.51); Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.50); Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.49)
- ✓ **informal:** "como é a prova do enade de ads, quantas questoes" → Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.48); ENADE 2008, questão 21 (0.36); Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.35); ENADE 2008, questão 14 (0.35)
- ✓ **palavras-chave:** "ENADE ADS prova componente específico formação geral" → Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.57); Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.47); Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.43); Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE (0.42)

### fora-receita

Esperado: nenhum trecho acima do limiar

- ✓ **formal:** "Qual é a receita de um bolo de cenoura?" → (nenhum acima do limiar)
- ✓ **informal:** "receita bolo cenoura facil" → (nenhum acima do limiar)
- ✓ **palavras-chave:** "bolo cenoura cobertura chocolate" → (nenhum acima do limiar)

### fora-futebol

Esperado: nenhum trecho acima do limiar

- ✓ **formal:** "Quem ganhou a Copa do Mundo de 2022?" → (nenhum acima do limiar)
- ✓ **informal:** "quem foi campeao da copa 2022" → (nenhum acima do limiar)
- ✓ **palavras-chave:** "copa do mundo 2022 campeão" → (nenhum acima do limiar)
