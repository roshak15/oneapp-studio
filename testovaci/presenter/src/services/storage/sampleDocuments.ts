import { StudyDocument } from '../../core/types/document';

export const SAMPLE_DOCUMENTS: Record<string, StudyDocument> = {
  os_processes: {
    id: 'doc-os-processes',
    title: 'Správa procesů, hierarchie a volání fork() v Linuxu',
    subtitle: 'Komplexní studijní materiál pro předmět Operační systémy (OS)',
    subject: 'Operační systémy a počítačové sítě',
    author: 'Mgr. Filip Hanel',
    school: 'Střední průmyslová škola elektrotechnická (SPŠE)',
    targetClass: '3. a 4. ročník SPŠE',
    date: '2026',
    tags: ['POSIX', 'Linux Kernel', 'fork()', 'PID', 'Copy-On-Write', 'Procesy'],
    summary:
      'Tento studijní přehled podrobně vysvětluje životní cyklus procesu v operačních systémech POSIX/Linux, adresní prostor, mechaniku systémového volání fork(), duplikaci deskriptorů a techniku Copy-On-Write (COW).',
    learning_objectives: [
      'Student odliší program na disku od běžícího procesu v RAM a doloží to na dvou instancích téhož programu s různým PID.',
      'Student zakreslí strom procesů (PID/PPID) k úryvku kódu se dvěma voláními fork() a zdůvodní počet vzniklých procesů.',
      'Student implementuje v jazyce C bezpečné větvení pomocí fork() s ošetřením chyby (-1) a čekáním na potomka přes waitpid().',
      'Student diagnostikuje v terminálu Linuxu zombie a sirotčí procesy (ps -eo pid,ppid,stat,comm, pstree) a navrhne odstranění jejich příčiny.'
    ],
    sections: [
      {
        id: 'sec-1',
        title: '1. Teoretický základ: Co je proces a Process Control Block',
        level: 1,
        content:
          'Proces je základní jednotkou alokace systémových prostředků a plánování v operačním systému. Na rozdíl od pasivního programu (binárního souboru uloženého na disku) je proces aktivní entitou s vlastním virtuálním adresním prostorem, čítačem instrukcí (PC), registry CPU a tabulkou otevřených souborů.',
        bullet_points: [
          '<strong>PID (Process Identifier):</strong> Unikátní kladné celé číslo jednoznačně identifikující proces v systému.',
          '<strong>PPID (Parent Process ID):</strong> Identifikátor rodičovského procesu, který daný proces vytvořil.',
          '<strong>Stavy procesu:</strong> Running (R), Sleeping/Interruptible (S), Uninterruptible Sleep (D), Zombie (Z), Stopped (T).'
        ],
        callout: {
          type: 'exam',
          title: 'Otázka k maturitní zkoušce z OS',
          content:
            'Rozdíl mezi procesem a vláknem (thread): Proces má vlastní oddělený virtuální adresní prostor (paměťovou izolaci). Vlákna jednoho procesu sdílejí stejný adresní prostor a globální proměnné, což zrychluje komunikaci, ale vyžaduje synchronizaci (Mutex).'
        },
        table: {
          headers: ['Vlastnost', 'Proces (Process)', 'Vlákno (POSIX Thread)'],
          rows: [
            ['Adresní prostor', 'Izolovaný (vlastní stránkovací tabulka)', 'Sdílený v rámci procesu'],
            ['Režie na přepnutí kontextu', 'Vysoká (změna MMU CR3 registru)', 'Nízká (pouze registry CPU a zásobník)'],
            ['Selhání paměti (Segfault)', 'Zhavaruje pouze daný proces', 'Zhavaruje celý mateřský proces'],
            ['Komunikace (IPC)', 'Potřebuje roury, sokety, sdílenou paměť', 'Přímo přes globální paměťové proměnné']
          ]
        }
      },
      {
        id: 'sec-2',
        title: '2. Systémové volání fork() a mechanika Copy-On-Write',
        level: 1,
        content:
          'V POSIXových systémech vzniká nový proces výhradně klonováním existujícího procesu pomocí systémového volání `fork()`. Jádro Linuxu duplikuje stav rodiče do potomka. Návratová hodnota volání `fork()` je klíčem k rozlišení běhu.',
        bullet_points: [
          '<code>pid == 0</code>: Kód vykonává nový <strong>potomek (child)</strong>.',
          '<code>pid > 0</code>: Kód vykonává původní <strong>rodič (parent)</strong>, hodnota je PID potomka.',
          '<code>pid == -1</code>: Došlo k chybě (např. vyčerpán limit procesů <code>EAGAIN</code>).'
        ],
        code: {
          language: 'c',
          highlight_lines: '8,10,14',
          snippet: `#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <sys/types.h>
#include <sys/wait.h>

int main(void) {
    printf("[RODIČ] Zahajuji proces PID: %d\\n", getpid());
    
    pid_t pid = fork();
    
    if (pid < 0) {
        perror("Chyba při volání fork()");
        return EXIT_FAILURE;
    } else if (pid == 0) {
        // Zde běží výhradně potomek
        printf("[POTOMEK] Jsem nová větev! Můj PID: %d, Rodič PPID: %d\\n", getpid(), getppid());
        exit(0);
    } else {
        // Zde pokračuje rodič
        printf("[RODIČ] Vytvořil jsem potomka s PID: %d, čekám na jeho ukončení...\\n", pid);
        wait(NULL); // Zabraňuje vzniku Zombie procesu!
        printf("[RODIČ] Potomek dokončen. Konec programu.\\n");
    }
    return EXIT_SUCCESS;
}`
        },
        callout: {
          type: 'warning',
          title: 'Pozor na Zombie procesy!',
          content:
            'Pokud potomek skončí a rodič nezavolá `wait()` nebo `waitpid()`, záznam potomka zůstane v tabulce procesů ve stavu Zombie (Z). Pokud zemře rodič dříve, sirotka (orphan) adoptuje proces `systemd` (PID 1).'
        },
        chart: {
          type: 'comparison',
          title: 'Časová režie vytvoření procesu vs. vlákna v Linuxu',
          description: 'Srovnání mikrosekund potřebných na vytvoření nové jednotky provádění na moderním x86-64 CPU.',
          xAxisLabel: 'Čas v mikrosekundách (µs)',
          data: [
            { label: 'fork() bez COW (plná kopie paměti 64MB)', value: 1850, color: '#f87171', unit: 'µs' },
            { label: 'fork() s Copy-On-Write (standard Linux)', value: 85, color: '#fbbf24', unit: 'µs' },
            { label: 'pthread_create() (vlákno v C)', value: 12, color: '#34d399', unit: 'µs' },
            { label: 'vfork() + execve()', value: 38, color: '#38bdf8', unit: 'µs' }
          ]
        }
      },
      {
        id: 'sec-3',
        title: '3. Vizualizace hierarchie procesů a stavového automatu',
        level: 1,
        content:
          'Procesy v Linuxu tvoří striktní stromovou hierarchii (Tree structure) s kořenem `systemd` (PID 1). Níže je znázorněn stavový automat přechodu mezi stavy procesu v jádře.',
        mermaid_diagram: `stateDiagram-v2
    [*] --> New: fork() alokace PCB
    New --> Ready: Zařazení do plánovací fronty (Runqueue)
    Ready --> Running: Scheduler vybere proces (Context Switch)
    Running --> Ready: Vypršel časový kvant (Preemption)
    Running --> Blocked: Čekání na I/O, signál, sleep()
    Blocked --> Ready: I/O dokončeno / signál doručen
    Running --> Terminated: exit() / SIGKILL / return 0
    Terminated --> [*]: Rodič zavolal wait() (Uvolnění PCB)`
      },
      {
        id: 'sec-4',
        title: '4. Praktická diagnostika a správa v Linux CLI',
        level: 1,
        content:
          'Správce systémů na SPŠE musí ovládat klíčové příkazy pro monitorování a ukončování procesů.',
        terminal: {
          command: 'ps -eo pid,ppid,user,stat,comm --forest | head -n 12',
          output: `  PID  PPID USER     STAT COMMAND
    1     0 root     Ss   systemd
  512     1 root     Ss   ├─systemd-journal
  820     1 root     Ss   ├─sshd
 1420   820 student  Ss   │ └─bash
 2150  1420 student  S+   │   └─my_server
 2151  2150 student  S+   │     ├─worker_child1
 2152  2150 student  S+   │     └─worker_child2
  940     1 root     Ss   └─cron`
        },
        callout: {
          type: 'tip',
          title: 'Tip pro cvičení v laboratoři',
          content:
            'Pro bezpečné ukončení procesu použijte příkaz `kill -15 <PID>` (SIGTERM – proces má možnost uložit data a zavřít deskriptory). Pouze v případě zatuhnutí použijte `kill -9 <PID>` (SIGKILL – nelze odchytit).'
        }
      }
    ],
    
  quiz_bank: [
    {
      id: "q1",
      text: "Jaký je hlavní rozdíl mezi procesem a vláknem?",
      type: "multiple_choice",
      options: [
        "Vlákno má vlastní oddělený paměťový prostor, proces sdílí paměť.",
        "Proces má vlastní oddělený paměťový prostor, vlákna uvnitř procesu sdílejí paměť.",
        "Proces běží v Kernel mode, vlákno v User mode.",
        "Mezi procesem a vláknem není v Linuxu žádný rozdíl."
      ],
      correct_index: 1,
      points: 1,
      feedback: "Vlákna jsou odlehčená, protože nesou pouze svůj zásobník a registry, ale data a haldu (heap) sdílejí s ostatními vlákny ve stejném procesu."
    },
    {
      id: "q2",
      text: "Které systémové volání se v POSIX/Linuxu používá pro vytvoření nového procesu?",
      type: "multiple_choice",
      options: [
        "create_process()",
        "new()",
        "fork()",
        "clone()"
      ],
      correct_index: 2,
      points: 1,
      feedback: "Systémové volání fork() vytvoří exaktní kopii rodičovského procesu. Volání clone() se typicky používá k vytváření vláken."
    },
    {
      id: "q3",
      text: "Co znamená pojem 'Zombie proces'?",
      type: "multiple_choice",
      options: [
        "Proces, který byl napaden virem.",
        "Proces, který zamrznul a čeká na I/O operaci (např. disk).",
        "Proces, který ukončil svůj běh, ale jeho rodič si ještě nevyzvedl jeho návratový kód (nevolal wait).",
        "Proces, který běží v nekonečné smyčce."
      ],
      correct_index: 2,
      points: 1,
      feedback: "Zombie proces uvolnil své paměťové prostředky, ale jeho PCB (záznam v tabulce procesů) stále existuje, dokud rodič neprovede wait()."
    },
    {
      id: "q4",
      text: "Program volá za sebou fork(); fork(); a poté printf(\"Ahoj\\n\");. Kolikrát se vypíše Ahoj a kolik procesů celkem poběží (včetně původního)?",
      type: "short_answer",
      correct_answer: "4× Ahoj, 4 procesy",
      points: 2,
      feedback: "Každý fork() zdvojnásobí počet běžících procesů: 1 → 2 → 4. Každý z nich vykoná printf, proto 4 výpisy."
    },
    {
      id: "q5",
      text: "V ps vidíš proces ve stavu Z, jehož rodič stále běží. Navrhni a zdůvodni správný postup odstranění zombie.",
      type: "open_ended",
      correct_answer: "kill -9 na zombie nezabere, protože proces už skončil. Je nutné opravit rodiče (doplnit wait()/waitpid() nebo obsluhu SIGCHLD), případně ukončit rodiče – zombie pak adoptuje init/systemd (PID 1) a uklidí ji.",
      points: 3,
      feedback: "Hodnotí se: pochopení, že zombie nelze zabít signálem, identifikace rodiče (PPID) a návrh opravy v kódu."
    }
  ],
  review_questions: [
      {
        id: 'q1',
        question: 'Jakou hodnotu vrací systémové volání fork() v potomkovi a jakou v rodiči?',
        answer: 'V potomkovi vrací 0. V rodiči vrací PID nově vytvořeného potomka (číslo > 0). V případě chyby vrací -1.',
        difficulty: 'easy',
        category: 'teorie'
      },
      {
        id: 'q2',
        question: 'Co znamená technika Copy-On-Write (COW) při volání fork()?',
        answer: 'Při fork() se fyzická paměť RAM nekopíruje ihned, ale pouze se označí stránky paměti jako read-only. Fyzická kopie stránky se vytvoří teprve v okamžiku, kdy rodič nebo potomek do dané paměti zapíše.',
        difficulty: 'medium',
        category: 'teorie'
      },
      {
        id: 'q3',
        question: 'Jaký je rozdíl mezi Zombie procesem a Orphan (sirotkem)?',
        answer: 'Zombie je ukončený proces, jehož návratový kód rodič ještě nepřečetl pomocí wait(). Orphan je běžící proces, jehož rodič už skončil; sirotka adoptuje init/systemd (PID 1).',
        difficulty: 'hard',
        category: 'teorie'
      }
    ]
  },

  ps_sockets: {
    id: 'doc-ps-sockets',
    title: 'Architektura TCP/IP, Síťové Sokety a 3-Way Handshake',
    subtitle: 'Výuková skripta pro předmět Počítačové sítě (PS)',
    subject: 'Operační systémy a počítačové sítě',
    author: 'Mgr. Filip Hanel',
    school: 'Střední průmyslová škola elektrotechnická (SPŠE)',
    targetClass: '3. a 4. ročník SPŠE',
    date: '2026',
    tags: ['TCP', 'UDP', 'IPv4', 'Sokety', '3-Way Handshake', 'Cisco', 'Wireshark'],
    summary:
      'Tato výuková skripta pokrývají transportní vrstvu modelu TCP/IP, princip spojované komunikace protokolu TCP, sekvenční navazování spojení a programování síťového klienta a serveru v jazyce C dle standardu POSIX BSD Sockets.',
    learning_objectives: [
      'Student porovná protokoly TCP a UDP a pro tři zadané aplikace (VoIP, přenos souboru, DNS dotaz) obhájí volbu transportního protokolu.',
      'Student analyzuje záznam navazování spojení (SYN, SYN-ACK, ACK) a určí, ve kterém kroku a proč spojení selhalo.',
      'Student implementuje v jazyce C základní TCP server (socket(), bind(), listen(), accept()) s kontrolou návratových hodnot.',
      'Student diagnostikuje naslouchající porty pomocí ss a netstat a posoudí bezpečnostní rozdíl mezi vazbou na 0.0.0.0 a 127.0.0.1.'
    ],
    sections: [
      {
        id: 'sec-ps-1',
        title: '1. Transportní vrstva: Porovnání TCP vs. UDP',
        level: 1,
        content:
          'Transportní vrstva zajišťuje logickou komunikaci mezi procesy běžícími na různých hostitelích. K identifikaci procesů se používají 16bitová čísla portů (0 až 65535).',
        table: {
          headers: ['Vlastnost', 'TCP (Transmission Control Protocol)', 'UDP (User Datagram Protocol)'],
          rows: [
            ['Typ komunikace', 'Spojovaná (před přenosem se naváže relace)', 'Nespojovaná (datagramy bez relace)'],
            ['Spolehlivost', 'Garantované doručení + potvrzování (ACK)', 'Nespolehlivá (žádné potvrzování)'],
            ['Pořadí paketů', 'Garantováno (pomocí Sequence Number)', 'Negarantováno (pakety mohou dojít napřeskáčku)'],
            ['Řízení toku a zahlcení', 'Ano (Sliding Window, Slow Start, Reno)', 'Ne (aplikace odesílá maximální rychlostí)'],
            ['Režie hlavičky', '20 až 60 bajtů', 'Přesně 8 bajtů'],
            ['Příklady použití', 'HTTP/HTTPS, SSH, FTP, SQL databáze', 'DNS, DHCP, VoIP, Online hry, Video streaming']
          ]
        },
        chart: {
          type: 'bar',
          title: 'Porovnání režie přenosu a propustnosti TCP vs UDP v LAN (10 Gbps)',
          description: 'Maximální využitelná datová propustnost payloadu při standardním MTU 1500 bajtů.',
          xAxisLabel: 'Užitečná propustnost (Gbps)',
          data: [
            { label: 'UDP Raw Stream (min. režie)', value: 9.85, color: '#34d399', unit: 'Gbps' },
            { label: 'TCP Single Stream (Flow Control)', value: 9.42, color: '#38bdf8', unit: 'Gbps' },
            { label: 'TCP s vysokou ztrátovostí (1% Packet Loss)', value: 4.80, color: '#f87171', unit: 'Gbps' }
          ]
        }
      },
      {
        id: 'sec-ps-2',
        title: '2. Navázání spojení: TCP 3-Way Handshake',
        level: 1,
        content:
          'Před zahájením obousměrného přenosu dat musí klient a server synchronizovat své počáteční sekvenční čísla (ISN - Initial Sequence Number). Tento proces se nazývá 3-cestný handshake.',
        mermaid_diagram: `sequenceDiagram
    autonumber
    participant K as Klient (SYN_SENT)
    participant S as Server (LISTEN -> SYN_RCVD -> ESTABLISHED)
    
    Note over K,S: 1. Krok: Žádost o spojení
    K->>S: TCP [SYN] Seq=1000, Win=65535
    Note over S: Server alokuje TCB buffer
    
    Note over K,S: 2. Krok: Potvrzení a odpověď serveru
    S->>K: TCP [SYN, ACK] Seq=5000, Ack=1001, Win=65535
    Note over K: Klient přechází do ESTABLISHED
    
    Note over K,S: 3. Krok: Potvrzení klienta
    K->>S: TCP [ACK] Seq=1001, Ack=5001
    Note over K,S: Spojení je NAVÁZÁNO (ESTABLISHED) - Zahájen obousměrný přenos dat!`,
        callout: {
          type: 'warning',
          title: 'Bezpečnostní útok: SYN Flood',
          content:
            'Pokud útočník odešle tisíce paketů `SYN` s podvrženou IP adresou a nedokončí 3. krok (`ACK`), server zahltí paměť čekajícími polootevřenými spojeními. Obrana: Zapnutí **SYN Cookies** v Linux kernelu (`sysctl -w net.ipv4.tcp_syncookies=1`).'
        }
      },
      {
        id: 'sec-ps-3',
        title: '3. Programování soketů v C: POSIX Server',
        level: 1,
        content:
          'Základní posloupnost volání pro TCP server v jazyce C na Linuxu.',
        code: {
          language: 'c',
          highlight_lines: '6,14,17,21',
          snippet: `#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <arpa/inet.h>

int main() {
    // 1. Vytvoření socket deskriptoru (IPv4, TCP)
    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
    
    struct sockaddr_in serv_addr;
    memset(&serv_addr, 0, sizeof(serv_addr));
    serv_addr.sin_family = AF_INET;
    serv_addr.sin_addr.s_addr = INADDR_ANY; // Naslouchat na všech rozhraních
    serv_addr.sin_port = htons(8080);       // Host to Network Short

    // 2. Přiřazení adresy a portu k socketu
    bind(server_fd, (struct sockaddr*)&serv_addr, sizeof(serv_addr));

    // 3. Povolení příchozích spojení (fronta velikosti 5)
    listen(server_fd, 5);
    printf("[SERVER] Server naslouchá na portu 8080/TCP...\\n");

    // 4. Přijetí příchozího spojení (blokující volání)
    struct sockaddr_in client_addr;
    socklen_t addr_len = sizeof(client_addr);
    int client_socket = accept(server_fd, (struct sockaddr*)&client_addr, &addr_len);
    printf("[SERVER] Připojen klient z IP: %s\\n", inet_ntoa(client_addr.sin_addr));

    char buffer[256] = "HTTP/1.1 200 OK\\r\\nContent-Length: 13\\r\\n\\r\\nAhoj SPSE!";
    write(client_socket, buffer, strlen(buffer));

    close(client_socket);
    close(server_fd);
    return 0;
}`
        }
      },
      {
        id: 'sec-ps-4',
        title: '4. Diagnostika síťových soketů v Linuxu',
        level: 1,
        content:
          'Moderní nástroj `ss` (Socket Statistics) nahrazuje zastaralý `netstat` a poskytuje detailní informace o TCP socketech v reálném čase.',
        terminal: {
          command: 'ss -tlpn',
          output: `State      Recv-Q Send-Q  Local Address:Port   Peer Address:Port Process
LISTEN     0      128           0.0.0.0:22          0.0.0.0:*    users:(("sshd",pid=820,fd=3))
LISTEN     0      5             0.0.0.0:8080        0.0.0.0:*    users:(("server_c",pid=4512,fd=3))
LISTEN     0      511         127.0.0.1:3000        0.0.0.0:*    users:(("node",pid=174,fd=19))`
        }
      }
    ],
    
  quiz_bank: [
    {
      id: "q-ps-quiz-1",
      text: "Server po spuštění v ss ukazuje 0.0.0.0:36895 místo očekávaného portu 8080. Jaká chyba v kódu je nejpravděpodobnější příčinou?",
      type: "multiple_choice",
      options: [
        "Chybí volání listen(), proto jádro přidělilo náhodný port.",
        "Port byl nastaven jako address.sin_port = 8080 bez převodu htons().",
        "Server byl spuštěn bez práv roota.",
        "Místo SOCK_STREAM byl použit SOCK_DGRAM."
      ],
      correct_index: 1,
      points: 2,
      feedback: "8080 = 0x1F90. Na little-endian x86 se bez htons() bajty prohodí na 0x901F = 36895. Proto je nutná konverze do síťového pořadí bajtů (Big-Endian)."
    },
    {
      id: "q-ps-quiz-2",
      text: "Výpis ss -tulpn ukazuje dva naslouchající sokety: 0.0.0.0:8080 a 127.0.0.1:3000. Která tvrzení jsou pravdivá?",
      type: "multiple_select",
      options: [
        "Na port 8080 se lze připojit i z jiného PC v učebně.",
        "Na port 3000 se lze připojit jen z tohoto počítače.",
        "Na port 3000 se lze připojit z celé sítě 192.168.10.0/24.",
        "Vazba na 0.0.0.0 zvětšuje útočnou plochu služby."
      ],
      correct_indices: [0, 1, 3],
      points: 2,
      feedback: "0.0.0.0 naslouchá na všech rozhraních (dostupné ze sítě), 127.0.0.1 jen na loopbacku. Služby, které nemají být veřejné, se vážou na 127.0.0.1."
    },
    {
      id: "q-ps-quiz-3",
      text: "Seřaď a posuď: klient pošle SYN, ale od serveru nikdy nepřijde SYN-ACK. Ve kterém stavu zůstane soket klienta?",
      type: "short_answer",
      correct_answer: "SYN-SENT",
      points: 1,
      feedback: "Klient po odeslání SYN čeká ve stavu SYN-SENT. Typická příčina: firewall zahazuje pakety nebo na cílovém portu nikdo nenaslouchá a RST je filtrován."
    },
    {
      id: "q-ps-quiz-4",
      text: "Navrhni, jakým postupem v CLI ověříš, že tvůj C server skutečně naslouchá na portu 8080/TCP a že se k němu lze připojit. Uveď příkazy a co v jejich výstupu kontroluješ.",
      type: "open_ended",
      correct_answer: "1) ss -tlnp | grep 8080 – stav LISTEN, adresa 0.0.0.0:8080 a PID procesu serveru. 2) Z jiného terminálu/PC: nc -v <IP> 8080 nebo telnet <IP> 8080 – úspěšné spojení. 3) Volitelně tcpdump/Wireshark – průběh SYN, SYN-ACK, ACK.",
      points: 3,
      feedback: "Hodnotí se: správná volba nástrojů, interpretace výstupu (LISTEN, adresa, PID) a ověření spojení z druhé strany."
    }
  ],
  review_questions: [
      {
        id: 'q-ps-1',
        question: 'Proč je nutné volat funkci htons() při nastavování čísla portu?',
        answer: 'Protože architektury x86 používají pořadí bajtů Little-Endian, zatímco síťové protokoly (Network Byte Order) vyžadují Big-Endian. Funkce htons() (Host To Network Short) převede 16bitové číslo do správného síťového formátu.',
        difficulty: 'medium',
        category: 'kod'
      },
      {
        id: 'q-ps-2',
        question: 'Které příznaky (TCP Flags) jsou nastaveny ve 2. kroku 3-Way Handshake?',
        answer: 'V paketu odeslaném serverem jsou nastaveny příznaky SYN a ACK (SYN-ACK paket).',
        difficulty: 'easy',
        category: 'teorie'
      }
    ]
  },
  www_servers: {
    id: 'doc-www-servers',
    title: 'WWW servery: Apache (httpd), Nginx, Reverse Proxy, Caddy a HTTPS',
    subtitle: 'Studijní výpisky a konfigurační šablony pro 4. ročník (AlmaLinux)',
    subject: 'Počítačové sítě a serverové služby (4.Op)',
    author: 'Mgr. Filip Hanel',
    school: 'VOŠ a SPŠE Františka Křižíka',
    targetClass: '4. ročník SPŠE (4.Op)',
    date: '2026',
    tags: ['WWW servery', 'Apache httpd', 'AlmaLinux', '.htaccess', 'VirtualHost', 'Nginx', 'Reverse Proxy', 'Caddy', 'HTTPS'],
    summary:
      'Komplexní přehled fungování webových serverů a klientů v architektuře klient–server, jejich tržního uplatnění a praktické konfigurace Apache (httpd), Nginx (včetně reverse proxy), Caddy a zabezpečení pomocí HTTPS/TLS na systému AlmaLinux.',
    learning_objectives: [
      'Student vysvětlí architekturu klient–server v HTTP/HTTPS komunikaci včetně role DNS, portů 80/443 a hlavičky Host.',
      'Student porovná hlavní webové klienty a servery (Nginx, Apache httpd, IIS, Cloudflare, Caddy) z hlediska architektury a uplatnění.',
      'Student nakonfiguruje na AlmaLinuxu Apache httpd (httpd.conf, DocumentRoot, VirtualHost, .htaccess) a ověří syntaxi přes httpd -t.',
      'Student vytvoří konfiguraci statického webu i reverzní proxy v Nginxu a vysvětlí rozdíl oproti automatickému HTTPS v Caddy.'
    ],
    sections: [
      {
        id: 'sec-www-1',
        title: '1. Architektura klient–server a HTTP/HTTPS komunikace',
        level: 1,
        content:
          'Webová komunikace stojí na modelu klient–server. Klient (webový prohlížeč nebo nástroj jako curl) aktivně odesílá požadavek (HTTP Request), zatímco WWW server trvale naslouchá na známém TCP portu (80 pro HTTP, 443 pro HTTPS) a vrací odpověď (HTTP Response) se stavovým kódem a obsahem.',
        bullet_points: [
          '<strong>DNS překlad:</strong> Převede doménové jméno (např. intranet.skola.local) na IP adresu serveru.',
          '<strong>Hlavička Host:</strong> Umožňuje hostovat více domén na jediné IP adrese (Name-based VirtualHost).',
          '<strong>Stavové kódy:</strong> 2xx úspěch (200 OK), 3xx přesměrování (301/302), 4xx chyba klienta (403 Forbidden, 404 Not Found), 5xx chyba serveru (500, 502 Bad Gateway).'
        ]
      },
      {
        id: 'sec-www-2',
        title: '2. WWW klienti a servery — přehled a tržní podíly',
        level: 1,
        content:
          'Na straně klientů dominují prohlížeče postavené na jádru Blink/Chromium (Google Chrome ~65 %, Microsoft Edge ~5 %), následované Apple Safari (~18 %, WebKit) a open-source Mozilla Firefoxem (~3 %, Gecko). Pro správu a testování jsou klíčoví CLI klienti curl a wget.',
        table: {
          headers: ['WWW server', 'Orientační podíl', 'Typické uplatnění'],
          rows: [
            ['Nginx', '~34 %', 'Vysoká souběžnost, statika, reverse proxy, load balancing'],
            ['Apache HTTP Server (httpd)', '~29 %', 'Sdílený webhosting, moduly, .htaccess, PHP/CMS'],
            ['Cloudflare Server', '~23 %', 'CDN, WAF, ochrana proti DDoS na okraji sítě'],
            ['LiteSpeed', '~13 %', 'Komerční a OpenLiteSpeed hosting s HTTP/3'],
            ['Microsoft IIS', '~5 %', 'Windows Server, ASP.NET, firemní intranety'],
            ['Caddy', '< 1 % (rostoucí)', 'Rychlé nasazení s plně automatickým HTTPS']
          ]
        }
      },
      {
        id: 'sec-www-3',
        title: '3. Apache HTTP Server (httpd) na AlmaLinuxu',
        level: 1,
        content:
          'V distribucích rodiny RHEL/AlmaLinux se Apache instaluje jako balíček `httpd`. Hlavní konfigurace leží v `/etc/httpd/conf/httpd.conf`, jednotlivé weby (VirtualHost) v `/etc/httpd/conf.d/*.conf` a výchozí kořen webu (`DocumentRoot`) v `/var/www/html`.',
        bullet_points: [
          '<strong>httpd.conf:</strong> Obsahuje globální direktivy ServerRoot, Listen, User/Group, DocumentRoot, Directory a IncludeOptional conf.d/*.conf.',
          '<strong>.htaccess:</strong> Lokální soubor v adresáři webu (přesměrování, ErrorDocument, Options -Indexes). Vyžaduje AllowOverride All a snižuje výkon kvůli opakovanému čtení z disku.',
          '<strong>VirtualHost:</strong> Odděluje více webů na jednom serveru podle ServerName (DNS), portu nebo IP adresy, každý s vlastním DocumentRoot a logy.'
        ],
        callout: {
          type: 'warning',
          title: 'SELinux a firewall na AlmaLinuxu',
          content:
            'Při zakládání vlastního DocumentRoot (např. /var/www/intranet) nezapomeňte na SELinux kontext httpd_sys_content_t (restorecon -Rv /var/www) a otevření portů přes firewall-cmd --permanent --add-service={http,https}.'
        }
      },
      {
        id: 'sec-www-4',
        title: '4. Nginx — DocumentRoot, konfigurace a VirtualHost',
        level: 1,
        content:
          'Nginx využívá asynchronní event-driven architekturu, díky které zvládá tisíce souběžných spojení s minimální paměťovou náročností. Hlavní soubor je `/etc/nginx/nginx.conf`, virtuální servery patří do `/etc/nginx/conf.d/*.conf` a kořenová složka se nastavuje direktivou `root`.',
        bullet_points: [
          '<strong>Žádná podpora .htaccess:</strong> Veškerá směrovací a bezpečnostní pravidla jsou soustředěna v centrálních konfiguračních souborech.',
          '<strong>Blok server {}:</strong> Obdoba <VirtualHost> v Apache; kombinuje listen, server_name, root a bloky location {}.',
          '<strong>Kontrola a reload:</strong> Před nasazením vždy ověřte konfiguraci příkazem nginx -t a proveďte systemctl reload nginx.'
        ]
      },
      {
        id: 'sec-www-5',
        title: '5. Reverse Proxy (Nginx), Caddy a HTTPS (TLS)',
        level: 1,
        content:
          'V moderní architektuře neběží aplikační servery (Node.js, Python, Java) přímo na portech 80/443. Před nimi stojí reverzní proxy (Nginx nebo Caddy), která ukončuje TLS spojení (HTTPS), přidává bezpečnostní hlavičky a přeposílá požadavky na lokální backend (127.0.0.1:3000).',
        bullet_points: [
          '<strong>Nginx Reverse Proxy:</strong> Používá proxy_pass a hlavičky Host, X-Real-IP, X-Forwarded-For, X-Forwarded-Proto. Na AlmaLinuxu vyžaduje SELinux boolean httpd_can_network_connect=1.',
          '<strong>Caddy:</strong> Konfigurace v Caddyfile (3–4 řádky), automatické získání i obnova TLS certifikátů od Let’s Encrypt přes ACME a výchozí přesměrování HTTP -> HTTPS.',
          '<strong>HTTPS (TLS 1.3):</strong> Zaručuje důvěrnost, integritu a ověření identity serveru X.509 certifikátem.'
        ]
      }
    ],
    quiz_bank: [
      {
        id: 'q-www-1',
        text: 'Kde se na AlmaLinuxu standardně nachází hlavní konfigurační soubor Apache (httpd) a složka pro virtuální weby?',
        type: 'multiple_choice',
        options: [
          '/etc/httpd/conf/httpd.conf a /etc/httpd/conf.d/*.conf',
          '/etc/apache2/apache2.conf a /etc/apache2/sites-enabled/',
          '/var/www/html/httpd.conf a /var/www/vhosts/',
          '/usr/share/httpd/config.ini a /etc/vhosts.d/'
        ],
        correct_indices: [0],
        points: 1,
        feedback: 'Rodina RHEL/AlmaLinux používá název služby httpd a strukturu /etc/httpd/conf/httpd.conf + /etc/httpd/conf.d/*.conf.'
      },
      {
        id: 'q-www-2',
        text: 'Jaká direktiva v httpd.conf nebo VirtualHostu musí být zapnuta, aby Apache vůbec zpracovával soubor .htaccess?',
        type: 'multiple_choice',
        options: [
          'AllowOverride All',
          'Options +Indexes',
          'EnableHtaccess On',
          'Require all granted'
        ],
        correct_indices: [0],
        points: 1,
        feedback: 'Při výchozím AllowOverride None Apache soubory .htaccess úplně ignoruje.'
      },
      {
        id: 'q-www-3',
        text: 'Která tvrzení platí pro server Nginx? (Vyber všechna správná)',
        type: 'multiple_select',
        options: [
          'Využívá asynchronní event-driven architekturu s nízkou spotřebou RAM.',
          'Nepodporuje soubory .htaccess — pravidla jsou centrálně v konfiguraci.',
          'Virtuální hostitelé se definují pomocí bloků server {} a direktivy root.',
          'Vyžaduje Windows Server a Active Directory.'
        ],
        correct_indices: [0, 1, 2],
        points: 2,
        feedback: 'Nginx je multiplatformní (primárně Linux), event-driven, nepoužívá .htaccess a definuje vhosty v blocích server {}.'
      },
      {
        id: 'q-www-4',
        text: 'Nginx na AlmaLinuxu jako reverse proxy vrací 502 Bad Gateway, přestože backend na 127.0.0.1:3000 lokálně přes curl funguje. Jaký příkaz nejčastěji vyřeší blokaci SELinuxem?',
        type: 'short_answer',
        correct_answer: 'setsebool -P httpd_can_network_connect 1',
        points: 2,
        feedback: 'SELinux ve výchozím stavu zakazuje webovému serveru otevírat odchozí síťová spojení na backend porty.'
      },
      {
        id: 'q-www-5',
        text: 'Jaká je hlavní výhoda webového serveru Caddy oproti ručně konfigurovanému Apache nebo Nginxu?',
        type: 'multiple_choice',
        options: [
          'Automatické získání a obnova HTTPS (TLS) certifikátů přes ACME a velmi stručný Caddyfile.',
          'Plná kompatibilita se všemi .htaccess soubory z Apache.',
          'Je integrován přímo do jádra Windows Serveru místo IIS.',
          'Nepotřebuje DNS záznamy pro veřejné domény.'
        ],
        correct_indices: [0],
        points: 1,
        feedback: 'Caddy vyniká automatickým HTTPS z krabice a extrémně stručnou konfigurací v souboru Caddyfile.'
      },
      {
        id: 'q-www-6',
        text: 'Které tři bezpečnostní vlastnosti zajišťuje protokol HTTPS (TLS)?',
        type: 'open_ended',
        correct_answer: 'Důvěrnost (šifrování přenosu), integritu (ochrana dat před změnou po cestě) a autentizaci serveru (ověření identity pomocí X.509 certifikátu vydaného důvěryhodnou CA).',
        points: 2,
        feedback: 'Hodnotí se všechny tři pilíře: důvěrnost, integrita a ověření identity serveru.'
      }
    ],
    review_questions: [
      {
        id: 'q-www-rev-1',
        question: 'Proč se na produkčních serverech doporučuje místo .htaccess zapisovat pravidla přímo do VirtualHost konfigurace?',
        answer: 'Apache při povoleném .htaccess prohledává při každém HTTP požadavku všechny nadřazené složky v cestě, což zvyšuje zátěž disku a zpomaluje odezvu.',
        difficulty: 'medium',
        category: 'teorie'
      },
      {
        id: 'q-www-rev-2',
        question: 'Jak ověříte syntaxi konfigurace Apache a Nginx před přenačtením služby?',
        answer: 'Pro Apache příkazem sudo httpd -t (nebo apachectl configtest), pro Nginx příkazem sudo nginx -t.',
        difficulty: 'easy',
        category: 'konfigurace'
      }
    ]
  }
};
