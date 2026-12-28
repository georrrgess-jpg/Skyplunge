'use strict';
// Names that scammers like to borrow, each with the addresses that really are theirs. Compared label by label,
// never as a piece of text somewhere in an address.
const FAMILIES = [
  ['Microsoft', 'microsoft.com microsoftonline.com live.com office.com office365.com outlook.com hotmail.com onedrive.com microsoft365.com windows.com sharepoint.com xbox.com msn.com skype.com azure.com microsoft.net windows.net onmicrosoft.com microsoftonline.us microsoftonline.cn microsoftonline.de msftauth.net microsoft.us microsoftsupport.com visualstudio.com microsoft.dev azure.net office.net cloud.microsoft bing.com 1drv.ms aka.ms microsoftonline-p.com microsoftonline-p.net s-microsoft.com microsoftstore.com bing.net skype.net azureedge.net'],
  ['Google', 'google.com gmail.com googlemail.com g.co youtube.com googleapis.com googleusercontent.com googleadservices.com youtube-nocookie.com google.co.uk google.de google.fr google.ca google.co.in google.com.br google.com.au google.co.jp google.dev goo.gl youtu.be blog.google googlesource.com android.com withgoogle.com'],
  ['Apple', 'apple.com icloud.com apple.co appleid.com me.com apple.news'],
  ['Amazon', 'amazon.com amazon.co.uk amazon.ca amazon.com.au amazon.de amazon.fr amazon.es amazon.it amazon.co.jp amazon.in amazon.com.br amazon.com.mx amazonaws.com amazonpay.com audible.com aws.amazon.com primevideo.com amazon.jobs payments-amazon.com amzn.com amazon.science amazon.dev amzn.to a.co aboutamazon.com'],
  ['PayPal', 'paypal.com paypal.me paypal.co.uk paypalobjects.com venmo.com paypal-community.com paypal-search.com paypal-communication.com'],
  ['Meta', 'facebook.com fb.com facebookmail.com meta.com instagram.com mail.instagram.com whatsapp.com whatsapp.net messenger.com threads.net threads.com oculus.com wa.me fb.me facebook.net fbcdn.net cdninstagram.com'],
  ['Netflix', 'netflix.com netflix.net netflixtechblog.com'], ['Disney+', 'disneyplus.com disney.com disney.go.com go.com'],
  ['LinkedIn', 'linkedin.com lnkd.in'], ['GitHub', 'github.com githubusercontent.com github.dev github.blog githubassets.com'], ['Dropbox', 'dropbox.com getdropbox.com dropbox.tech dropboxusercontent.com'],
  ['Adobe', 'adobe.com adobe.net adobe.io acrobat.com adobelogin.com'], ['DocuSign', 'docusign.com docusign.net'],
  ['Yahoo', 'yahoo.com yahoo.co.jp yahoo.co.uk yahoo.fr yahoo.de yahoo.ca aol.com yahoo.net yimg.com'],
  ['Spotify', 'spotify.com spotify.design'], ['Discord', 'discord.com discordapp.com discord.gg discord.new discord.dev'], ['Steam', 'steampowered.com steamcommunity.com steamstatic.com'],
  ['Roblox', 'roblox.com rbxcdn.com'], ['Epic Games', 'epicgames.com'], ['TikTok', 'tiktok.com tiktokcdn.com'], ['X', 'twitter.com x.com t.co'],
  ['Coinbase', 'coinbase.com'], ['Binance', 'binance.com binance.us binance.org'], ['MetaMask', 'metamask.io'], ['Ledger', 'ledger.com'],
  ['Wells Fargo', 'wellsfargo.com wellsfargoadvisors.com'], ['Bank of America', 'bankofamerica.com bofa.com'], ['Chase', 'chase.com jpmorganchase.com jpmorgan.com'],
  ['Capital One', 'capitalone.com capitalone.co.uk'], ['American Express', 'americanexpress.com amex.com'], ['Santander', 'santander.com santander.co.uk santanderbank.com santander.com.br santander.es'],
  ['HSBC', 'hsbc.com hsbc.co.uk hsbc.com.hk hsbc.ca member-hsbc-group.com'], ['Citibank', 'citibank.com citi.com citibankonline.com citicards.com'], ['Barclays', 'barclays.co.uk barclays.com barclaysus.com'],
  ['USPS', 'usps.com usps.gov'], ['UPS', 'ups.com'], ['FedEx', 'fedex.com'], ['DHL', 'dhl.com dhl.de dhl.co.uk'],
  ['Royal Mail', 'royalmail.com'], ['Canada Post', 'canadapost.ca canadapost-postescanada.ca'], ['Australia Post', 'auspost.com.au'],
  ['eBay', 'ebay.com ebay.co.uk ebay.de ebay.ca ebay.com.au ebay-kleinanzeigen.de kleinanzeigen.de ebayinc.com ebay-us.com ebay-mediacentre.co.uk'], ['Walmart', 'walmart.com walmart.ca'], ['Costco', 'costco.com costco.ca costco-static.com'],
  ['Shopify', 'shopify.com shop.app shopify.dev myshopify.com shopify.engineering'], ['Stripe', 'stripe.com stripe.dev'], ['Cash App', 'cash.app'], ['Zelle', 'zellepay.com zelle.com'],
  ['OpenAI', 'openai.com chatgpt.com chatgpt.site sora.com'], ['Zoom', 'zoom.us zoom.com'], ['Booking.com', 'booking.com'], ['Airbnb', 'airbnb.com'],
  ['AT&T', 'att.com att.net'], ['Verizon', 'verizon.com verizon.net'], ['Comcast', 'comcast.com comcast.net xfinity.com'],
  ['IRS', 'irs.gov'], ['Social Security', 'ssa.gov'], ['Intuit', 'intuit.com turbotax.com'], ['McAfee', 'mcafee.com'], ['Norton', 'norton.com nortonlifelock.com'],
  // Wallets and exchanges. A stolen sign-in there cannot be undone.
  ['Kraken', 'kraken.com'], ['KuCoin', 'kucoin.com'], ['Bybit', 'bybit.com'], ['OKX', 'okx.com'], ['Gemini', 'gemini.com'], ['Trezor', 'trezor.io'],
  ['Phantom', 'phantom.app phantom.com'], ['Trust Wallet', 'trustwallet.com'], ['Uniswap', 'uniswap.org'], ['PancakeSwap', 'pancakeswap.finance'],
  ['OpenSea', 'opensea.io'], ['Blockchain.com', 'blockchain.com'], ['Crypto.com', 'crypto.com'], ['Exodus', 'exodus.com'], ['Robinhood', 'robinhood.com'],
  ['Bitget', 'bitget.com'], ['Upbit', 'upbit.com'], ['Raydium', 'raydium.io'], ['Polymarket', 'polymarket.com'], ['WalletConnect', 'walletconnect.com walletconnect.org walletconnect.network'],
  // Parcels.
  ['Aramex', 'aramex.com aramex.net'], ['DPD', 'dpd.com dpd.co.uk dpd.de'], ['Evri', 'evri.com'], ['Correos', 'correos.es'], ['La Poste', 'laposte.fr laposte.net'],
  ['Chronopost', 'chronopost.fr'], ['Colissimo', 'colissimo.fr'], ['Mondial Relay', 'mondialrelay.fr mondialrelay.com'], ['PostNL', 'postnl.nl postnl.com'], ['PostNord', 'postnord.com postnord.se postnord.dk postnord.no'],
  ['InPost', 'inpost.pl inpost.co.uk'], ['Poste Italiane', 'poste.it posteitaliane.it'], ['Purolator', 'purolator.com'],
  // Shops and marketplaces.
  ['Shopee', 'shopee.com'], ['Lazada', 'lazada.com'], ['AliExpress', 'aliexpress.com aliexpress.us'], ['Alibaba', 'alibaba.com alibabacloud.com alibabagroup.com'], ['Etsy', 'etsy.com'], ['Vinted', 'vinted.com vinted.fr'],
  ['Allegro', 'allegro.pl allegrolokalnie.pl'], ['Leboncoin', 'leboncoin.fr'], ['Mercado Libre', 'mercadolibre.com mercadolivre.com mercadolivre.com.br mercadopago.com'], ['Rakuten', 'rakuten.com rakuten.co.jp'], ['Zalando', 'zalando.com zalando.de'],
  // Banks and cards.
  ['BBVA', 'bbva.com bbva.es bbva.mx'], ['CaixaBank', 'caixabank.es caixabank.com'], ['Bradesco', 'bradesco.com.br'], ['Nubank', 'nubank.com.br'], ['Crédit Agricole', 'credit-agricole.fr credit-agricole.com'],
  ['BNP Paribas', 'bnpparibas.com bnpparibas.net bnpparibas'], ['Société Générale', 'societegenerale.com societegenerale.fr'], ['Sparkasse', 'sparkasse.de'], ['Commerzbank', 'commerzbank.de commerzbank.com'], ['Deutsche Bank', 'deutsche-bank.de db.com'],
  ['Revolut', 'revolut.com'], ['Lloyds Bank', 'lloydsbank.com lloydsbank.co.uk'], ['NatWest', 'natwest.com'], ['Scotiabank', 'scotiabank.com'], ['Westpac', 'westpac.com.au'], ['CommBank', 'commbank.com.au'],
  ['U.S. Bank', 'usbank.com'], ['Truist', 'truist.com'], ['USAA', 'usaa.com'], ['Navy Federal', 'navyfederal.org'], ['Charles Schwab', 'schwab.com schwabplan.com'], ['Mastercard', 'mastercard.com mastercard.us syf.com'],
  ['Capitec', 'capitecbank.co.za'], ['HDFC Bank', 'hdfcbank.com'], ['ICICI Bank', 'icicibank.com'], ['Maybank', 'maybank.com maybank2u.com.my'], ['Raiffeisen', 'raiffeisen.ch raiffeisen.at raiffeisen.com'], ['PostFinance', 'postfinance.ch'], ['Swisscom', 'swisscom.ch swisscom.com'],
  ['Swedbank', 'swedbank.com swedbank.se swedbank.lt swedbank.lv swedbank.ee'], ['Nordea', 'nordea.com nordea.fi nordea.se nordea.dk nordea.no'], ['Danske Bank', 'danskebank.com danskebank.dk'], ['Rabobank', 'rabobank.nl rabobank.com'],
  ['ABN AMRO', 'abnamro.nl abnamro.com'], ['Belfius', 'belfius.be'], ['UniCredit', 'unicredit.it unicreditgroup.eu unicredit.de buddyunicredit.it'], ['Intesa Sanpaolo', 'intesasanpaolo.com'], ['Monzo', 'monzo.com'],
  ['Sicredi', 'sicredi.com.br'], ['Sicoob', 'sicoob.com.br'], ['Davivienda', 'davivienda.com'], ['Bancolombia', 'bancolombia.com grupobancolombia.com'], ['Desjardins', 'desjardins.com'], ['SMBC', 'smbc.co.jp smbc-card.com'], ['MUFG', 'mufg.jp mufg.com mufgamericas.com'],
  ['Swiss Post', 'post.ch swisspost.ch swisspost.com'], ['SwissPass', 'swisspass.ch'], ['Couriers Please', 'couriersplease.com.au'], ['An Post', 'anpost.com anpost.ie'], ['Marktplaats', 'marktplaats.nl'], ['OLX', 'olx.com olx.pl olx.pt olx.ro olx.ua olx.bg olx.com.br'],
  ['imToken', 'token.im'], ['Uphold', 'uphold.com'], ['myGov', 'my.gov.au'], ['HMRC', 'hmrc.gov.uk'],
  // The rest of an ordinary day.
  ['Telegram', 'telegram.org telegram.me t.me'], ['Snapchat', 'snapchat.com'], ['Twitch', 'twitch.tv twitch.com'], ['WeTransfer', 'wetransfer.com we.tl'], ['PlayStation', 'playstation.com'], ['Nintendo', 'nintendo.com nintendo.net'],
  ['T-Mobile', 't-mobile.com'], ['Vodafone', 'vodafone.com vodafone.co.uk vodafone.de vodafoneziggo.nl'], ['Telstra', 'telstra.com telstra.com.au'], ['Bloxlink', 'blox.link'], ['Zimbra', 'zimbra.com'], ['Ticketmaster', 'ticketmaster.com'],
  ['GoDaddy', 'godaddy.com'], ['Cloudflare', 'cloudflare.com cloudflare.dev'], ['Agoda', 'agoda.com'], ['Expedia', 'expedia.com'], ['Temu', 'temu.com'], ['Shein', 'shein.com'],
].map(([brand, domains]) => ({ brand, domains: domains.split(' ') }));

// Names that are also ordinary words, surnames or places. They count only together with a word such as "login".
const PLAIN = new Set('live windows prime mail shop office azure ledger chase audible steamstatic meta apple steam stripe zoom booking phantom gemini exodus kraken norton allegro blockchain crypto temu evri threads messenger oculus outlook me go google android discord correos raiffeisen disney target telegram robinhood blog cloud github twitch cash amazon poste credit token post uphold'.split(' '));
// One letter away from a borrowed name, and yet words or names of their own.
const OWN_WORDS = new Set('trust ubank opensearch openseadragon deutschebahn mayank mobile chargepoint checkpoint finance karen karaken trevor revolt revolute switch twister cloud cosco goggle goggles stripes strip stripe tripe shoppe shopper correo citybank morton horton barclay amazona amazing canvas outlooks discords disc zeller norten mainland pretender shopping alibi metal metas intuitu usbanks polymarkets commerce exposed'.split(' '));
const names = new Map();
for (const g of FAMILIES) for (const domain of g.domains) {
  const label = domain.split('.')[0];
  if (label.length >= 4 && !['blog', 'mail', 'cash', 'poste', 'credit', 'cloud'].includes(label)) names.set(label, g);
}
const of = (label) => FAMILIES.find((g) => g.brand === label);
for (const [name, label] of [['appleid', 'Apple'], ['steam', 'Steam'], ['docu-sign', 'DocuSign'], ['mercadolivre', 'Mercado Libre'], ['creditagricole', 'Crédit Agricole'], ['trust-wallet', 'Trust Wallet'], ['coin-base', 'Coinbase'], ['meta-mask', 'MetaMask'], ['wellsfarg0', 'Wells Fargo'], ['tmobile', 'T-Mobile'], ['steamcommunity', 'Steam'], ['swisspost', 'Swiss Post'], ['imtoken', 'imToken'], ['couriersplease', 'Couriers Please'], ['wellsfargo', 'Wells Fargo'], ['office365', 'Microsoft'], ['onedrive', 'Microsoft'], ['allegrolokalnie', 'Allegro'], ['whats-app', 'Meta'], ['royal-mail', 'Royal Mail'], ['bankofamerica', 'Bank of America']]) names.set(name, of(label));
for (const [name, label] of [['usps', 'USPS'], ['fedex', 'FedEx'], ['dhl', 'DHL'], ['hsbc', 'HSBC'], ['okx', 'OKX'], ['dpd', 'DPD']]) names.set(name, of(label));

const under = (host, name) => host === name || host.endsWith('.' + name);
// Some companies own an ending: "mydhl.express.dhl".
const belongs = (host, group) => group.domains.some((name) => under(host, name)) || host.split('.').at(-1) === group.brand.toLowerCase().replace(/[^a-z]/g, '');
// Of the plain words, those where a page of someone else's under that name is nearly always after a wallet.
const WALLETS = new Set(['ledger', 'exodus', 'kraken', 'phantom', 'uphold', 'gemini']);
module.exports = { WALLETS, FAMILIES, PLAIN, OWN_WORDS, names, under, belongs };
