# Servery a klienti v síti (Windows a Linux / AlmaLinux)

**Rozsah:** 3 × 45 minut · **Ročník:** 4. ročník (4.Op) · **Prostředí:** AlmaLinux 9 + Windows Server / klient · **Výstup:** žák rozlišuje serverové a klientské služby, nastaví virtuální weby na AlmaLinuxu (DNS, port, IP), rozumí certifikátům HTTPS, aktivnímu/pasivnímu FTP, poštovním protokolům i `dnsmasq`.

## 1. Model klient–server a síťové porty

- **Server:** služba (démon), která trvale běží a čeká na požadavky na známém portu.
- **Klient:** aplikace uživatele, která spojení aktivně zahajuje z dočasného portu.
- **Rozdělení portů (TCP / UDP):**
  - `0–1023` — systémové (*well-known*) porty (`80`, `443`, `22`, `53`)
  - `1024–49151` — registrované aplikační porty (`3389`, `8080`)
  - `49152–65535` — dynamické (ephemeral) klientské porty

### Srovnání serverových platforem: AlmaLinux vs. Windows Server

| Oblast | AlmaLinux 9 (RHEL ekosystém) | Windows Server (2022 / 2025) |
|---|---|---|
| **Správa služeb** | `systemd` (`systemctl`) | Správce serveru, `services.msc`, PowerShell |
| **Konfigurace** | Textové soubory v `/etc/` | GUI konzole, Registry, GPO |
| **Firewall** | `firewalld` (`firewall-cmd`), `nftables` | Windows Defender Firewall |
| **Bezpečnost** | SELinux (Enforcing), POSIX práva | NTFS ACL, Active Directory, Kerberos |
| **Hlavní nasazení** | Web, proxy, DNS/DHCP (`dnsmasq`), pošta | Active Directory, IIS (.NET), SMB |

## 2. Webové servery a weboví klienti

### Přehled webových serverů a jak často se používají

| Webový server | Platforma | Podíl a typické nasazení v praxi |
|---|---|---|
| **Nginx** | Linux, BSD, Windows | **~34 % webů (1. místo).** Reverzní proxy, load balancer, rychlý statický web a kontejnery. |
| **Apache (`httpd`)** | Linux (AlmaLinux), Windows | **~28 % webů.** Klasický LAMP stack a sdílený hosting díky modulům a `.htaccess`. |
| **Microsoft IIS** | Windows Server | **~4 % veřejného webu, silný ve firmách.** Integrace s Active Directory a ASP.NET. |
| **Caddy / LiteSpeed** | Multiplatformní | Moderní alternativy: automatické HTTPS (Caddy), rychlá náhrada Apache (LiteSpeed). |

### Weboví klienti a instalace Apache na AlmaLinuxu

- **Grafické prohlížeče:** **Mozilla Firefox** (Gecko), **Google Chrome / Chromium**, **Microsoft Edge**, **Brave** (Blink), **Apple Safari** (WebKit na macOS/iOS).
- **Terminál a diagnostika:** `curl` (kontrola hlaviček), `wget` (stahování), Postman (testování API), `lynx`.
- **Hlavní cesty Apache (`httpd`) na AlmaLinuxu:**
  - konfigurace: `/etc/httpd/conf/httpd.conf` a `/etc/httpd/conf.d/*.conf`
  - data webů: `/var/www/html`

```bash
dnf install -y httpd mod_ssl
systemctl enable --now httpd
firewall-cmd --permanent --add-service=http --add-service=https && firewall-cmd --reload
```

## 3. Virtuální weby (VirtualHost) na AlmaLinuxu

| Kategorie VirtualHost | Podle čeho server web pozná | Hlavní výhoda / omezení | Kdy se používá |
|---|---|---|---|
| **1. Podle DNS (Name-based)** | HTTP hlavička `Host:` (doména v URL) | Stačí **1 IP adresa** a port `80`/`443`; vyžaduje DNS | **Nejčastější v praxi** (hosting desítek domén) |
| **2. Podle portu (Port-based)** | Číslo TCP portu (`:80`, `:8080`, `:8443`) | Nepotřebuje DNS ani další IP; port se píše do URL | Interní administrace, testovací weby v labu |
| **3. Podle IP (IP-based)** | Cílová IP adresa síťové karty (`.11` vs. `.12`) | Oddělené rozhraní/VLAN; spotřebuje více IPv4 adres | Oddělení interního a veřejného webu na serveru |

### Ukázka konfigurace 3 kategorií VirtualHost (`/etc/httpd/conf.d/weby.conf`)

- **Podle DNS:** dva bloky `<VirtualHost *:80>` s různým `ServerName` (`web1.skola.local`, `web2.skola.local`).
- **Podle portu:** direktiva `Listen 8080` a blok `<VirtualHost *:8080>`.
- **Podle IP:** blok `<VirtualHost 192.168.10.12:80>` vázaný na konkrétní adresu.

```apache
# 1) Podle DNS (Name-based)
<VirtualHost *:80>
    ServerName web1.skola.local
    DocumentRoot /var/www/web1
</VirtualHost>

# 2) Podle portu (Port-based)
Listen 8080
<VirtualHost *:8080>
    DocumentRoot /var/www/admin-8080
</VirtualHost>

# 3) Podle IP adresy (IP-based)
<VirtualHost 192.168.10.12:80>
    DocumentRoot /var/www/ipweb
</VirtualHost>
```

## 4. HTTPS a digitální certifikáty

- **HTTP (`TCP 80`):** nešifrovaný přenos — hesla i formuláře lze v síti odposlechnout.
- **HTTPS (`TCP 443`):** HTTP zabalené do šifrovaného tunelu **TLS**.
- **3 pilíře TLS certifikátu (X.509):**
  1. **Šifrování (důvěrnost)** přenášených dat
  2. **Integrita** (ochrana proti podvržení obsahu po cestě)
  3. **Ověření identity serveru** podpisem certifikační autority (**CA**)

### Typy certifikátů a generování na AlmaLinuxu

- **Důvěryhodná CA (Let's Encrypt / `certbot`, DigiCert):** prohlížeč certifikátu automaticky věří (zelený/šedý zámek bez varování).
- **Self-signed (samo-podepsaný certifikát):** vytvořený správcem přes `openssl` pro školní lab nebo interní test; šifruje, ale prohlížeč ohlásí neznámou autoritu.
- **SNI (Server Name Indication):** umožní provozovat více HTTPS domén (Name-based VirtualHost) na jediné IP adrese.

```bash
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
  -keyout /etc/pki/tls/private/lab.key \
  -out /etc/pki/tls/certs/lab.crt \
  -subj "/CN=web1.skola.local"
```

## 5. Přenos souborů a vzdálená správa: FTP, SSH a SMB

| Služba | Port(y) | K čemu slouží | Servery (Linux / Windows) | Klienti (PC / mobil) |
|---|---|---|---|---|
| **FTP / FTPS** | `TCP 21` (řídicí), `TCP 20` / pasivní porty | Přenos souborů (FTP nešifrovaně, FTPS s TLS) | `vsftpd`, `ProFTPD` (AlmaLinux); **IIS FTP**, **FileZilla Server** (Win) | **FileZilla**, **WinSCP**, Total Commander, `lftp` |
| **SSH / SFTP** | `TCP 22` | Šifrovaný terminál a bezpečný přenos souborů | **OpenSSH (`sshd`)** (AlmaLinux i Windows Server) | `ssh`, **PuTTY**, **WinSCP**, **MobaXterm**, Termius |
| **SMB / CIFS** | `TCP 445` | Sdílení síťových složek a tiskáren v LAN | **Windows File Server**, **Samba (`smbd`)** (AlmaLinux) | **Průzkumník Windows** (`\\server\sdileni`), `smbclient`, Finder |

### Aktivní vs. pasivní FTP (rozdíl v portech a chování za NATem)

| Režim FTP | Řídicí kanál (příkazy) | Datový kanál (přenos souborů) | Průchod přes NAT a firewall |
|---|---|---|---|
| **Aktivní FTP (PORT)** | Klient (`>1023`) → Server **`TCP 21`** | **Server (`TCP 20`) → Klient (`>1023`)** | **Selhává za NATem klienta** (router zablokuje příchozí spojení ze serveru). |
| **Pasivní FTP (PASV)** | Klient (`>1023`) → Server **`TCP 21`** | **Klient (`>1023`) → Server (`TCP 40000–40100`)** | **Funguje za NATem klienta** (obě spojení otevírá klient směrem na server). |

## 6. Elektronická pošta: SMTP, POP3 a IMAP

| Protokol | Standardní / TLS porty | Účel protokolu | Hlavní vlastnost v praxi |
|---|---|---|---|
| **SMTP** | `TCP 25` (mezi servery), **`587` (STARTTLS)**, **`465` (SMTPS)** | **Odesílání pošty** z klienta a přenos mezi servery | Klient odesílá přes `587` nebo `465` s přihlášením. |
| **POP3** | `TCP 110` / **`995` (POP3S)** | **Stahování pošty** ze serveru do jednoho zařízení | Zprávy stáhne lokálně; nevhodné pro souběžnou práci na PC i mobilu. |
| **IMAP** | `TCP 143` / **`993` (IMAPS)** | **Synchronizace schránky** přímo na serveru | Složky i přečtené e-maily jsou stejné na PC, v mobilu i webmailu. |

### Poštovní servery a e-mailoví klienti

- **Poštovní servery na AlmaLinuxu:** **Postfix** (SMTP — odesílání) + **Dovecot** (IMAP / POP3 — schránky).
- **Poštovní servery na Windows a v cloudu:** **Microsoft Exchange Server**, **hMailServer**, MailEnable; Microsoft 365, Google Workspace.
- **Desktopoví a mobilní klienti:**
  - **Mozilla Thunderbird** (Windows, Linux, macOS)
  - **Apple Mail / iMail** (nativní klient na iOS, iPadOS a macOS)
  - **Microsoft Outlook** (Windows, macOS, iOS, Android)
  - **Roundcube / SOGo** (webmail v prohlížeči), **K-9 Mail** (Android)

## 7. Síťová infrastruktura: DNS, DHCP (`dnsmasq`) a další služby

| Služba | Port(y) | K čemu slouží | Servery (Linux / Windows) | Klienti a diagnostika |
|---|---|---|---|---|
| **DNS** | `UDP/TCP 53` | Překlad domén na IP (`A`, `AAAA`, `CNAME`, `MX`, `PTR`) | **`dnsmasq`**, **BIND (`named`)**, `Unbound`; **Windows DNS** | Systémový resolver, `dig`, `nslookup`, `host` |
| **DHCP** | `UDP 67` (srv), `UDP 68` (klient) | Automatické přidělení IP, masky, brány a DNS (**DORA**) | **`dnsmasq`**, **Kea / ISC `dhcpd`**; **Windows DHCP**, MikroTik | `NetworkManager`, `dhclient`, `ipconfig /renew` |
| **NTP** | `UDP 123` | Přesný čas (nutný pro TLS certifikáty, AD a logy) | **`chronyd`** (AlmaLinux), **Windows Time (`W32Time`)** | `chronyc`, `timedatectl`, `w32tm` |
| **RDP** | `TCP/UDP 3389` | Vzdálená grafická plocha | **Windows Remote Desktop**, `xrdp` (Linux) | **Připojení ke vzdálené ploše (`mstsc`)**, **Remmina** |
| **SNMP** | `UDP 161` / `162` | Monitoring serverů a síťových prvků | `snmpd` (`net-snmp`), Windows SNMP | **Zabbix**, PRTG, LibreNMS |

### `dnsmasq` na AlmaLinuxu: DNS + DHCP v jediné službě

- **`dnsmasq`** kombinuje lehký **DNS forwarder** (s lokálními záznamy) a **DHCP server**.
- Ideální pro školní laboratoř, pobočku nebo virtuální sítě na AlmaLinuxu.
- Konfigurace leží v `/etc/dnsmasq.conf`:

```ini
interface=ens192
domain=skola.local
address=/web1.skola.local/192.168.10.10
server=1.1.1.1
dhcp-range=192.168.10.100,192.168.10.200,255.255.255.0,12h
dhcp-option=option:router,192.168.10.1
dhcp-option=option:dns-server,192.168.10.10
```

## 8. Pracovní list (3 × 45 min) a kontrolní otázky

| Hodina | Praktický úkol v labu | Výstup k odevzdání |
|---|---|---|
| **1. Webové servery a VirtualHost** | Nainstaluj `httpd` na AlmaLinuxu, nastav VirtualHost podle DNS, portu `:8080` a IP adresy. Ověř v Mozilla Firefoxu a přes `curl`. | Výpis `httpd -t`, zobrazení všech 3 webů a srovnání Nginx, Apache a IIS. |
| **2. HTTPS certifikát a FTP/SSH/SMB** | Vygeneruj certifikát přes `openssl`, zapni HTTPS (`443`). Vyzkoušej přenos přes `vsftpd` (aktivní vs. pasivní FTP) a přes `sftp`/`WinSCP`. | Ukázka certifikátu v prohlížeči a vysvětlení portů `21`/`20` vs. pasivního FTP. |
| **3. `dnsmasq` (DNS + DHCP) a pošta** | Nastav `dnsmasq` pro DNS i DHCP na AlmaLinuxu, ověř přidělení IP a překlad `web1.skola.local`. Porovnej IMAP a POP3 v Thunderbirdu / iMail. | Funkční DHCP/DNS na klientovi a přehled portů SMTP, IMAP a POP3. |

### Kontrolní otázky s klíčem

1. **Jaký je hlavní rozdíl v typickém nasazení webových serverů Nginx, Apache a IIS?** Nginx dominuje jako rychlá reverzní proxy, load balancer a server pro statický obsah; Apache je standardem pro LAMP a sdílený hosting s `.htaccess`; IIS se používá na Windows Serveru s Active Directory a .NET.
2. **Jak Apache na AlmaLinuxu rozliší dva virtuální weby na stejné IP adrese a stejném portu 80?** Pomocí Name-based VirtualHost — přečte doménu z HTTP hlavičky `Host:` a porovná ji s direktivou `ServerName`.
3. **Proč aktivní FTP selhává za domácím NATem a jak to řeší pasivní FTP?** U aktivního FTP navazuje server datové spojení z portu `TCP 20` zpět na klienta, což NAT zablokuje. U pasivního FTP otevře řídicí (`21`) i datové spojení (na vysoký port serveru) sám klient.
4. **Co zajišťuje TLS certifikát u HTTPS a jaký je rozdíl mezi certifikátem od CA (Let's Encrypt) a self-signed certifikátem?** Zajišťuje šifrování, integritu a ověření identity serveru. Certifikátu od důvěryhodné CA prohlížeče automaticky věří, zatímco u self-signed certifikátu zobrazí varování.
5. **Proč zvolit IMAP místo POP3 při čtení pošty v Thunderbirdu na PC i v Apple Mail (iMail) na iOS a jaké šifrované porty používají SMTP a IMAP?** IMAP synchronizuje složky a stav přečtení přímo na serveru pro všechna zařízení, zatímco POP3 stahuje poštu lokálně. Šifrované SMTP používá `TCP 587` nebo `465`, šifrovaný IMAP `TCP 993`.
6. **Jakou roli plní `dnsmasq` na AlmaLinuxu a na jakých portech běží DNS a DHCP?** `dnsmasq` spojuje lokální DNS server/forwarder a DHCP server do jedné služby. DNS běží na `UDP/TCP 53`, DHCP na `UDP 67` (server) a `UDP 68` (klient).
