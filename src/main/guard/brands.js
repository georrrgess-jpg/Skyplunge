'use strict';
// Names that scammers like to borrow, each with the addresses that really are theirs. Compared label by label,
// never as a piece of text somewhere in an address.
const FAMILIES = [
  ['Microsoft', 'microsoft.com microsoftonline.com live.com office.com office365.com outlook.com hotmail.com onedrive.com microsoft365.com windows.com sharepoint.com xbox.com msn.com skype.com azure.com microsoft.net windows.net onmicrosoft.com microsoftonline.us microsoftonline.cn microsoftonline.de msftauth.net microsoft.us microsoftsupport.com visualstudio.com microsoft.dev azure.net office.net cloud.microsoft bing.com 1drv.ms aka.ms microsoftonline-p.com microsoftonline-p.net s-microsoft.com microsoftstore.com bing.net skype.net azureedge.net'],
  ['Google', 'google.com gmail.com googlemail.com g.co youtube.com googleapis.com googleusercontent.com googleadservices.com youtube-nocookie.com google.co.uk google.de google.fr google.ca google.co.in google.com.br google.com.au google.co.jp google.dev goo.gl youtu.be blog.google googlesource.com android.com withgoogle.com'],
  ['Apple', 'apple.com icloud.com icloud.com.cn apple.com.cn apple.co appleid.com me.com apple.news'],
  ['Amazon', 'amazon.com amazon.co.uk amazon.ca amazon.com.au amazon.de amazon.fr amazon.es amazon.it amazon.co.jp amazon.in amazon.com.br amazon.com.mx amazonaws.com amazonpay.com audible.com aws.amazon.com primevideo.com amazon.jobs payments-amazon.com amazonpayments.com amzn.com amazon.science amazon.dev amzn.to a.co aboutamazon.com'],
  ['PayPal', 'paypal.com paypal.me paypal.co.uk paypalobjects.com venmo.com paypal-community.com paypal-search.com paypal-communication.com'],
  ['Meta', 'facebook.com fb.com facebookmail.com meta.com instagram.com mail.instagram.com whatsapp.com whatsapp.net messenger.com threads.net threads.com oculus.com wa.me fb.me facebook.net fbcdn.net cdninstagram.com'],
  ['Netflix', 'netflix.com netflix.net netflixtechblog.com'], ['Disney+', 'disneyplus.com disney.com disney.go.com go.com'],
  ['LinkedIn', 'linkedin.com lnkd.in'], ['GitHub', 'github.com githubusercontent.com github.dev github.blog githubassets.com'], ['Dropbox', 'dropbox.com getdropbox.com dropbox.tech dropboxusercontent.com'],
  ['Adobe', 'adobe.com adobe.net adobe.io acrobat.com adobelogin.com'], ['DocuSign', 'docusign.com docusign.net'],
  ['Yahoo', 'yahoo.com yahoo.co.jp yahoo.co.uk yahoo.fr yahoo.de yahoo.ca aol.com yahoo.net yimg.com'],
  ['Spotify', 'spotify.com spotify.design'], ['Discord', 'discord.com discordapp.com discord.gg discord.new discord.dev'], ['Steam', 'steampowered.com steamcommunity.com steamstatic.com'],
  ['Roblox', 'roblox.com rbxcdn.com'], ['Epic Games', 'epicgames.com'], ['TikTok', 'tiktok.com tiktokcdn.com'], ['X', 'twitter.com x.com t.co'],
  ['Coinbase', 'coinbase.com'], ['Binance', 'binance.com binance.us binance.org'], ['MetaMask', 'metamask.io'], ['Ledger', 'ledger.com'],
  ['Wells Fargo', 'wellsfargo.com wellsfargoadvisors.com'], ['Bank of America', 'bankofamerica.com bofa.com'], ['Chase', 'chase.com jpmorganchase.com jpmorgan.com chasebank.com'],
  ['Capital One', 'capitalone.com capitaloneshopping.com capitalonetravel.com capitalonebank.com capitalone.co.uk'], ['American Express', 'americanexpress.com amex.com aexp.com amextravel.com'], ['Santander', 'santander.com santander.co.uk santanderbank.com santander.com.br santander.es'],
  ['HSBC', 'hsbc.com hsbc.co.uk hsbc.com.hk hsbc.ca member-hsbc-group.com hsbcnet.com hsbcinnovationbanking.com'], ['Citibank', 'citibank.com citi.com citibankonline.com citicards.com'], ['Barclays', 'barclays.co.uk barclays.com barclaysus.com barclaycard.co.uk barclaycardus.com'],
  ['USPS', 'usps.com usps.gov'], ['UPS', 'ups.com'], ['FedEx', 'fedex.com fedexoffice.com'], ['DHL', 'dhl.com dhl.de dhl.co.uk dhlparcel.nl dhlparcel.com dhlparcel.co.uk dhlecommerce.com'],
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
  ['U.S. Bank', 'usbank.com'], ['Truist', 'truist.com'], ['USAA', 'usaa.com'], ['Navy Federal', 'navyfederal.org'], ['Charles Schwab', 'schwab.com schwabplan.com'], ['Mastercard', 'mastercard.com mastercard.us mastercardconnect.com mastercardservices.com syf.com'],
  ['Capitec', 'capitecbank.co.za'], ['HDFC Bank', 'hdfcbank.com'], ['ICICI Bank', 'icicibank.com'], ['Maybank', 'maybank.com maybank2u.com.my'], ['Raiffeisen', 'raiffeisen.ch raiffeisen.at raiffeisen.com'], ['PostFinance', 'postfinance.ch'], ['Swisscom', 'swisscom.ch swisscom.com'],
  ['Swedbank', 'swedbank.com swedbankpay.com swedbank.se swedbank.lt swedbank.lv swedbank.ee'], ['Nordea', 'nordea.com nordea.fi nordea.se nordea.dk nordea.no'], ['Danske Bank', 'danskebank.com danskebank.dk'], ['Rabobank', 'rabobank.nl rabobank.com'],
  ['ABN AMRO', 'abnamro.nl abnamro.com'], ['Belfius', 'belfius.be'], ['UniCredit', 'unicredit.it unicreditgroup.eu unicredit.de buddyunicredit.it'], ['Intesa Sanpaolo', 'intesasanpaolo.com'], ['Monzo', 'monzo.com'],
  ['Sicredi', 'sicredi.com.br'], ['Sicoob', 'sicoob.com.br'], ['Davivienda', 'davivienda.com'], ['Bancolombia', 'bancolombia.com grupobancolombia.com'], ['Desjardins', 'desjardins.com'], ['SMBC', 'smbc.co.jp smbc-card.com'], ['MUFG', 'mufg.jp mufg.com mufgamericas.com'],
  ['Swiss Post', 'post.ch swisspost.ch swisspost.com'], ['SwissPass', 'swisspass.ch'], ['Couriers Please', 'couriersplease.com.au'], ['An Post', 'anpost.com anpost.ie'], ['Marktplaats', 'marktplaats.nl'], ['OLX', 'olx.com olx.pl olx.pt olx.ro olx.ua olx.bg olx.com.br'],
  ['imToken', 'token.im'], ['Uphold', 'uphold.com'], ['myGov', 'my.gov.au'], ['HMRC', 'hmrc.gov.uk'],
  // The rest of an ordinary day.
  ['Telegram', 'telegram.org telegram.me t.me'], ['Snapchat', 'snapchat.com'], ['Twitch', 'twitch.tv twitch.com'], ['WeTransfer', 'wetransfer.com we.tl'], ['PlayStation', 'playstation.com'], ['Nintendo', 'nintendo.com nintendo.net'],
  ['T-Mobile', 't-mobile.com'], ['Vodafone', 'vodafone.com vodafone.co.uk vodafone.de vodafoneziggo.nl'], ['Telstra', 'telstra.com telstra.com.au'], ['Bloxlink', 'blox.link'], ['Zimbra', 'zimbra.com'], ['Ticketmaster', 'ticketmaster.com'],
  ['GoDaddy', 'godaddy.com'], ['Cloudflare', 'cloudflare.com cloudflare.dev'], ['Agoda', 'agoda.com'], ['Expedia', 'expedia.com'], ['Temu', 'temu.com'], ['Shein', 'shein.com'],
].map(([brand, domains]) => ({ brand, domains: domains.split(' ') }));

// The countries in which a company is known to use its own name. Anyone can hold that name in the others, so an address
// that is missing here gets a second look, never a stop. A list that is too short costs a needless warning.
const EUROPE = 'at be ch cz de dk es fi fr gr hr hu ie it lt lu lv nl no pl pt ro se si sk co.uk';
const LANDS = [
  ['Microsoft', 'microsoft', 'at be ca ch co.jp co.uk com.au de es fr it jp nl pl se'], ['Microsoft', 'skype', 'de fr'],
  ['Apple', 'apple', 'at be ca ch co.jp co.kr co.uk co.nz com.au com.br com.mx com.sg com.tr de dk es fi fr hk ie in it jp nl no pl pt ru se tw'],
  ['Amazon', 'amazon', 'ae at ch cl cn co co.jp co.za com.be com.cn com.co com.ng com.tr dk eg ie lu nl pl pt sa se sg'], ['Amazon', 'audible', 'ca co.jp co.uk com.au com.br de es fr in it'],
  ['PayPal', 'paypal', EUROPE + ' ca co.il co.jp com.au com.br com.hk com.mx com.sg eu in jp'],
  ['Meta', 'facebook', EUROPE + ' ca in jp com.br com.mx com.au'], ['Netflix', 'netflix', EUROPE + ' ca com.au com.br com.mx jp in'],
  ['LinkedIn', 'linkedin', 'cn de fr es it ca co.uk com.br in'], ['Adobe', 'adobe', 'ca co.uk de fr'],
  ['DocuSign', 'docusign', 'ca co.uk com.au com.br com.es de fr in it jp mx nl'], ['Spotify', 'spotify', 'de fr es it se nl co.uk com.br'],
  ['Binance', 'binance', 'ae bh kz th tr'], ['Chase', 'chase', 'co.uk'], ['Capital One', 'capitalone', 'ca'],
  ['American Express', 'americanexpress', 'at be ca ch co.jp co.uk com.ar com.au com.hk com.mx com.sg com.tw de es fi fr in it nl no se'],
  ['Santander', 'santander', 'at be ch cl com.ar com.co com.mx com.pe com.uy de it nl no pl pt'],
  ['HSBC', 'hsbc', 'ae am be bm ch co.id co.in co.jp co.kr co.mu co.nz co.th com.ar com.au com.bd com.bh com.br com.cn com.cy com.eg com.mt com.mx com.my com.ph com.qa com.sg com.tr com.tw com.vn cz de es fr gr ie it lk lu nl pl'],
  ['Citibank', 'citibank', 'ae co.id co.in co.jp co.kr co.th com.au com.bh com.br com.cn com.hk com.my com.ph com.sg com.tw com.vn cz hu pl ru'],
  ['Barclays', 'barclays', 'ae ch de es fr ie in it lu pt'], ['FedEx', 'fedex', 'ca cn de fr it'],
  ['DHL', 'dhl', 'ae at be bg ca ch cn co.id co.il co.in co.jp co.kr co.nz co.th co.za com.ar com.au com.br com.cn com.hk com.mx com.my com.pl com.sg com.tr com.tw cz dk ee es fi fr gr hr hu ie in it jp lt lu lv mx nl no pl pt ro rs ru se si sk'],
  ['DPD', 'dpd', 'at be bg ch cz ee es fr hr hu ie it lt lu lv nl pl pt ro ru si sk'],
  ['eBay', 'ebay', 'at be ch cn co.jp co.th com.cn com.hk com.my com.sg com.tw dk es fi fr gr ie in it nl no ph pl pt se vn'],
  ['Walmart', 'walmart', 'cl cn co.cr co.za com.ar com.br com.gt com.hn com.mx com.ni com.sv io'], ['Costco', 'costco', 'co.jp co.kr co.nz co.uk com.au com.cn com.mx com.tw es fr is se'],
  ['Shopify', 'shopify', 'be ca co.id co.nz co.uk co.za com.au com.br com.co com.hk com.mx com.ng com.ph com.sg de dk es fr ie in io it jp kr my nl no pt se'],
  ['Zoom', 'zoom', 'com.cn'], ['Booking.com', 'booking', EUROPE + ' cn com.cn ru'],
  ['Airbnb', 'airbnb', EUROPE + ' ae ca cat cl co.cr co.id co.il co.in co.kr co.nz co.th co.ve co.za com.ar com.au com.bo com.br com.bz com.co com.ec com.ee com.gt com.hk com.hn com.hr com.mt com.my com.ni com.pa com.pe com.ph com.py com.ro com.sg com.sv com.tr com.tw com.ua com.vn gy io is jp me mx rs ru'],
  ['Intuit', 'intuit', 'ca co.uk com.au com.br fr in'], ['Aramex', 'aramex', 'co.nz co.za com.au'], ['PostNL', 'postnl', 'be de'], ['PostNord', 'postnord', 'com de fi'],
  ['InPost', 'inpost', 'be es eu fr it lu nl pt'], ['Shopee', 'shopee', 'cl cn co.id co.th com.br com.co com.mx com.my es fr in ph pl sg tw vn'],
  ['Lazada', 'lazada', 'cn co.id co.th com.my com.ph com.vn sg vn'], ['AliExpress', 'aliexpress', 'ru'], ['Alibaba', 'alibaba', 'cn co.jp com.cn'],
  ['Vinted', 'vinted', EUROPE + ' ee'], ['Allegro', 'allegro', 'cz hu sk'],
  ...['mercadolibre', 'mercadopago'].map((name) => ['Mercado Libre', name, 'cl co.cr com.ar com.bo com.br com.co com.do com.ec com.gt com.hn com.mx com.ni com.pa com.pe com.py com.sv com.uy com.ve cr']),
  ['Rakuten', 'rakuten', 'at ca co.uk com.tw de es fr it'], ['Zalando', 'zalando', EUROPE + ' bg ee'],
  ['BBVA', 'bbva', 'ch cl com.ar com.co com.uy com.ve de fr it pe pt'], ['CaixaBank', 'caixabank', 'pt'], ['Nubank', 'nubank', 'com.co com.mx'], ['BNP Paribas', 'bnpparibas', 'be ch de es fr it lu pl pt'],
  ['Deutsche Bank', 'deutsche-bank', 'at be ch es it lu nl pl pt'], ['Commerzbank', 'commerzbank', 'at ch cz fr lu'], ['Scotiabank', 'scotiabank', 'ca cl com.co com.mx com.pe com.uy'],
  ['Mastercard', 'mastercard', EUROPE + ' ae bg ca cl cn co.id co.il co.in co.jp co.kr co.nz co.th co.za com.ar com.au com.br com.cn com.co com.cy com.eg com.gt com.hk com.mt com.mx com.my com.pe com.ph com.pr com.sg com.tr com.tw com.ua com.uy com.ve com.vn ee eu in is jp kz rs ru ua'],
  ['Maybank', 'maybank', 'co.id com.my com.ph com.sg'], ['Maybank', 'maybank2u', 'com.ph com.sg'], ['Raiffeisen', 'raiffeisen', 'al ba bg hr hu it li lu ro rs ru ua'], ['Swisscom', 'swisscom', 'li'],
  ['Nordea', 'nordea', 'ee lt lu lv pl'], ['Danske Bank', 'danskebank', 'co.uk de fi ie no se'], ['Rabobank', 'rabobank', 'be co.nz com.au de ie'], ['UniCredit', 'unicredit', 'at ba bg cz eu hr hu ro rs si sk'],
  ['Monzo', 'monzo', 'co.uk'], ['Etsy', 'etsy', 'ca co.uk de fr'], ['OLX', 'olx', 'ba co.id co.za com.eg com.lb com.pk in kz uz'], ['T-Mobile', 't-mobile', 'at co.uk cz de hu nl pl us'],
  ['Ticketmaster', 'ticketmaster', EUROPE + ' ae ca cl co.il co.nz co.za com.au com.br com.mx com.tr sg'], ['Expedia', 'expedia', EUROPE + ' ca co.id co.in co.jp co.kr co.nz co.th com.ar com.au com.br com.hk com.my com.ph com.sg com.tw com.vn mx'],
  ['Shein', 'shein', 'co.uk com.br com.co com.hk com.mx com.sg com.vn se tw'], ['Nintendo', 'nintendo', EUROPE + ' ca co.jp co.kr co.za com.au com.hk eu ru tw'], ['PlayStation', 'playstation', 'eu'],
  ['Telegram', 'telegram', ''], ['Bybit', 'bybit', 'eu kz nl'], ['Kraken', 'kraken', ''], ['McAfee', 'mcafee', 'co.jp jp'], ['Twitch', 'twitch', ''],
];
for (const [brand, name, lands] of LANDS) FAMILIES.find((g) => g.brand === brand).domains.push(...lands.split(' ').filter(Boolean).map((land) => name + '.' + land));
// These hold their name in nearly every country there is.
const EVERYWHERE = new Set(['google', 'yahoo', 'hotmail', 'vodafone', 'msn', 'disney', 'nintendo']);

// Names that are also ordinary words, surnames or places. They count only together with a word such as "login".
const PLAIN = new Set('live windows prime mail shop office azure ledger chase audible steamstatic meta apple steam stripe zoom booking phantom gemini exodus kraken norton allegro blockchain crypto temu evri threads messenger oculus outlook me go google android discord correos raiffeisen disney target telegram robinhood blog cloud github twitch cash amazon poste credit token post uphold irs'.split(' '));
// One letter away from a borrowed name, and yet words or names of their own.
const OWN_WORDS = new Set('trust ubank opensearch openseadragon deutschebahn mayank mobile chargepoint checkpoint finance karen karaken trevor revolt revolute switch twister cloud cosco goggle goggles stripes strip stripe tripe shoppe shopper correo citybank morton horton barclay amazona amazing canvas outlooks discords disc zeller norten mainland pretender shopping alibi metal metas intuitu usbanks polymarkets commerce exposed'.split(' '));
const names = new Map();
for (const g of FAMILIES) for (const domain of g.domains) {
  const label = domain.split('.')[0];
  if (label.length >= 4 && !['blog', 'mail', 'cash', 'poste', 'credit', 'cloud'].includes(label)) names.set(label, g);
}
const of = (label) => FAMILIES.find((g) => g.brand === label);
for (const [name, label] of [['appleid', 'Apple'], ['steam', 'Steam'], ['docu-sign', 'DocuSign'], ['mercadolivre', 'Mercado Libre'], ['creditagricole', 'Crédit Agricole'], ['trust-wallet', 'Trust Wallet'], ['coin-base', 'Coinbase'], ['meta-mask', 'MetaMask'], ['wellsfarg0', 'Wells Fargo'], ['tmobile', 'T-Mobile'], ['steamcommunity', 'Steam'], ['swisspost', 'Swiss Post'], ['imtoken', 'imToken'], ['couriersplease', 'Couriers Please'], ['wellsfargo', 'Wells Fargo'], ['office365', 'Microsoft'], ['onedrive', 'Microsoft'], ['allegrolokalnie', 'Allegro'], ['whats-app', 'Meta'], ['royal-mail', 'Royal Mail'], ['bankofamerica', 'Bank of America']]) names.set(name, of(label));
for (const [name, label] of [['usps', 'USPS'], ['fedex', 'FedEx'], ['dhl', 'DHL'], ['hsbc', 'HSBC'], ['okx', 'OKX'], ['dpd', 'DPD'], ['irs', 'IRS'], ['ebay', 'eBay'], ['bbva', 'BBVA']]) names.set(name, of(label));

const under = (host, name) => host === name || host.endsWith('.' + name);
// Some companies own an ending: "mydhl.express.dhl".
const belongs = (host, group) => group.domains.some((name) => under(host, name)) || host.split('.').at(-1) === group.brand.toLowerCase().replace(/[^a-z]/g, '');
// Of the plain words, those where a page of someone else's under that name is nearly always after a wallet.
const WALLETS = new Set(['ledger', 'exodus', 'kraken', 'phantom', 'uphold', 'gemini']);
// Short or everyday names that count when a word like "verify" is stuck to them: "chaseverify", "irs-refund".
const BORROWED = new Set(['chase', 'amazon', 'apple', 'google', 'usps', 'irs', 'fedex', 'hsbc', 'dhl', 'ebay', 'etsy', 'venmo', 'steam', 'github', 'discord', 'telegram', 'robinhood', 'outlook', 'icloud']);
module.exports = { WALLETS, BORROWED, EVERYWHERE, FAMILIES, PLAIN, OWN_WORDS, names, under, belongs };
