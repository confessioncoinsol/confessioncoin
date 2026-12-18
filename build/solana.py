"""The only places where the 2014 site is changed to fit Solana / pump.fun.
Every change is listed here so it is easy to review against the original.
Elements with class cfn-ca / cfn-pump / cfn-dex / cfn-sym / cfn-* are filled in by app.js from /api/config,
so the contract address can be set after launch without rebuilding.
"""

CA = '<span class="cfn-ca">(announced at launch)</span>'
PUMP = '<a target="_blank" class="cfn-pump" href="https://pump.fun">pump.fun</a>'


def rep(s, old, new, count=1):
    assert old in s, 'not found: ' + old[:80]
    return s.replace(old, new, count)


def patch_page(page):
    # nav: the block explorer now is Solscan, showing every penance paid to the confession wallet
    page = rep(page, 'target="_blank" href="https://web.archive.org/web/2015/http://explorer.confessioncoin.com/"',
               'target="_blank" class="cfn-explorer" href="https://solscan.io/"')
    return page


def patch(h, about, faucets, exchanges, download, pools, social):
    # ---- home: penance can be paid in ConfessionCoins or SOL, from a Solana wallet
    h = rep(h, 'It will cost you a random amount from 1-5 ConfessionCoins to post your confession.',
            'It will cost you a random amount from <span class="cfn-range">1-5</span> ConfessionCoins'
            ' (or <span class="cfn-sol-range">0.0001-0.0005</span> SOL) to post your confession.')
    a = h.index("<i>Don't have any coins yet?")
    b = h.index('</i>', a) + len('</i>')
    h = h[:a] + ('<i>Don\'t have any coins yet?  Get some free coins from the <a href="#faucets">faucet</a>'
                 ' or buy them on ' + PUMP + '.  You will need a Solana wallet like Phantom, see'
                 ' <a href="#download">download</a>.<br>NOTE: Your confession is stored in the memo of your penance payment, on the Solana blockchain, forever.'
                 '  And yes, we are ignoring spam/non-sensical confessions entered.</i>') + h[b:]
    h = rep(h, 'placeholder="Your CFN address for receiving Tips on this confession (optional) ..."',
            'placeholder="Your Solana address for receiving Tips on this confession (optional) ..."')
    # the 2014 box was hidden on phones; most Solana wallets are phones, so it is shown everywhere
    h = rep(h, '<div id="confession-box-form" class="hide-mobile">', '<div id="confession-box-form">')

    # ---- about: chain facts replace the 2014 scrypt specs
    a = about.index('Port: 3651')
    about = about[:a] + (
        'Blockchain: Solana<br>\n'
        'Contract address: ' + CA + '<br>\n'
        'Launched on: ' + PUMP + '<br>\n'
        'Total supply: <span class="cfn-supply">1,000,000,000</span> ConfessionCoins<br>\n'
        'Penance wallet: <a target="_blank" class="cfn-explorer cfn-penance" href="https://solscan.io/">(loading)</a><br>\n'
        '<br>\nThe original 2014 coin: Scrypt, 70M supply, 45 second blocks, 10 CFN reward, DigiShield.<br>\n')

    # ---- faucet: a working faucet at the top, the 2014 giveaways below
    faucets = rep(faucets, '<hr><br>\n', '<hr><br>\n'
                  '<b>ConfessionCoin Faucet</b><br>\n'
                  'Get <span class="cfn-faucet-amount">10000</span> free ConfessionCoins once a day, enough to pay your penance.'
                  '  Your wallet needs a little SOL (<span class="cfn-faucet-min">0.001</span>) for network fees.<br><br>\n'
                  '<form method="post" action="#" id="faucet-form" class="confession-form">\n'
                  '<input type="text" id="faucet-address" name="faucet-address" value="" placeholder="Your Solana address ..." />\n'
                  '<div style="text-align: right; margin: 4px 0;">\n'
                  '<a href="#" id="faucet-use-wallet" style="float: left; margin: 4px 0;">use my wallet</a>\n'
                  '<input style="padding: 5px;" id="faucet-submit" type="submit" value="Get Coins" class="confession-box-submit button" />\n'
                  '</div>\n</form>\n<br>\n')

    # ---- exchanges: the 2014 exchanges are gone; pump.fun is where it trades now
    a = exchanges.index('<a target="_blank" href="https://www.allcoin.com')
    b = exchanges.index('<br><br>', a)
    exchanges = exchanges[:a] + (
        PUMP + '<br>\n'
        '<a target="_blank" class="cfn-dex" href="https://dexscreener.com/solana">DexScreener</a><br>\n'
        '<br>Contract address: ' + CA + '\n') + exchanges[b:]

    # ---- download: a Solana wallet replaces the 2014 Qt wallet
    a = download.index('<a href="#download" data-scroll="dl-win">')
    download = download[:a] + (
        '<a href="#download" data-scroll="dl-sol">Wallet Instructions</a><br>\n'
        '<a href="#download" data-scroll="dl-buy">Buying Instructions</a><br>\n'
        '<a href="#download" data-scroll="dl-git">Github Instructions</a><br>\n'
        '<br>\n\n'
        '<a id="dl-sol">\n<h2>Wallet Instructions</h2>\n</a>\n<hr><br>\n'
        'ConfessionCoin lives on Solana now.  Download a Solana wallet: <a target="_blank" href="https://phantom.com/download">Phantom</a>'
        ' or <a target="_blank" href="https://solflare.com/download">Solflare</a> (desktop browser extension or phone app).<br><br>\n'
        'Add some SOL to it, then come back to this site and press Confess.  Your wallet will ask you to approve the penance.<br><br>\n'
        '<i>NOTE: On a phone, open confessioncoin from the browser inside the Phantom or Solflare app.</i>\n<br><br>\n\n'
        '<a id="dl-buy">\n<h2>Buying Instructions</h2>\n</a>\n<hr><br>\n'
        'Buy ConfessionCoins on ' + PUMP + ', or get some free coins from the <a href="#faucets">faucet</a>.<br><br>\n'
        'Contract address: ' + CA + '\n<br><br>\n\n') + download[download.index('<a id="dl-git">'):download.index('<a id="dl-min">')]

    return h, about, faucets, exchanges, download, pools, social
