<!--

var ROOT = 'http://confessioncoin.com/';

var MAX_ADDRESS_SIZE = 64;
var MAX_CONFESSION_SIZE = 500;

function cfn_alert(text)
{
    var d = document.getElementById('main-alert');
    d.innerHTML = '<p>' + text + '</p>';

    $("#main-alert").dialog({
        modal: true,
        width: '500px',
        height: 'auto',
        buttons: [
            {
                text: "OK",
                click: function() {
                    $( this ).dialog("close");
                }
            }
        ]
    });
}

function show_loader()
{
    $.loader({
        className:"cfn-loader-image",
        content:''
    });
}

function hide_loader()
{
    $.loader('close');
}

function gen_random_amount(min, max)
{
    return min + Math.floor(Math.random() * (max - min + 1));
}

function gen_confessions(page, sort)
{
    var xmlhttp;
    if (window.XMLHttpRequest)
    {
        // code for IE7+, Firefox, Chrome, Opera, Safari
        xmlhttp = new XMLHttpRequest();
    }
    else
    {
        // code for IE6, IE5
        xmlhttp = new ActiveXObject("Microsoft.XMLHTTP");
    }
    xmlhttp.onreadystatechange=function()
    {
        if (xmlhttp.readyState == 4)
        {
            $('#search_result_div').html(xmlhttp.responseText);
            hide_loader();
        }
    }

    show_loader();
    xmlhttp.open("POST", ROOT + "script/gen_confessions.php?page=" + page + "&sort=" + sort, true);
    xmlhttp.send(null);
}

function confessioncoin_search(term, did)
{
    var xmlhttp;
    if (window.XMLHttpRequest)
    {
        // code for IE7+, Firefox, Chrome, Opera, Safari
        xmlhttp = new XMLHttpRequest();
    }
    else
    {
        // code for IE6, IE5
        xmlhttp = new ActiveXObject("Microsoft.XMLHTTP");
    }
    xmlhttp.onreadystatechange=function()
    {
        if (xmlhttp.readyState == 4)
        {
            $('#' + did).html(xmlhttp.responseText);
        }
    }

    if (term.length < 1)
    {
        gen_confessions(0, 0);
    }
    else if (term.charAt(term.length-1) != ' ')
    {
        xmlhttp.open("POST", ROOT + "script/confessioncoin_search.php?term=" + term, true);
        xmlhttp.send(null);
    }
}

function update_user_data(id, like, me_too)
{
    var xmlhttp;
    if (window.XMLHttpRequest)
    {
        // code for IE7+, Firefox, Chrome, Opera, Safari
        xmlhttp = new XMLHttpRequest();
    }
    else
    {
        // code for IE6, IE5
        xmlhttp = new ActiveXObject("Microsoft.XMLHTTP");
    }
    xmlhttp.onreadystatechange=function()
    {
        if (xmlhttp.readyState == 4)
        {
            hide_loader();
            console.log("GOT BACK DATA: " + xmlhttp.responseText);
            if (xmlhttp.responseText.length > 0)
            {
                if (xmlhttp.responseText.indexOf('success') != -1)
                {
                    // increment the id containing the count
                    var num_likes = $('#num-likes-' + id).text();
                    num_likes = parseInt(num_likes) + parseInt(like);
                    if (!isNaN(num_likes))
                    {
                        $('#num-likes-' + id).text(num_likes);
                    }

                    var num_me_too = $('#num-me_too-' + id).text();
                    num_me_too = parseInt(num_me_too) + parseInt(me_too);
                    if (!isNaN(num_me_too))
                    {
                        $('#num-me_too-' + id).text(num_me_too);
                    }
                }
                else
                {
                    cfn_alert(xmlhttp.responseText);
                }
            }
            else
            {
                cfn_alert('Failed to update this entry at this time.  Please try again later.');
            }
        }
    }
    show_loader();

    xmlhttp.open("POST", ROOT + "script/update_user_data.php?id=" + id + "&like=" + like + "&me_too=" + me_too, true);
    xmlhttp.send(null);
}

function post_confession(confession, tip_address)
{
    // do nothing if the message is blank
    if (confession === "")
    {
        cfn_alert("Please enter a confession!");
        return;
    }
    var amount = gen_random_amount(1, 5);
    var xmlhttp;
    if (window.XMLHttpRequest)
    {
        // code for IE7+, Firefox, Chrome, Opera, Safari
        xmlhttp = new XMLHttpRequest();
    }
    else
    {
        // code for IE6, IE5
        xmlhttp = new ActiveXObject("Microsoft.XMLHTTP");
    }
    xmlhttp.onreadystatechange=function()
    {
        if (xmlhttp.readyState == 4)
        {
            hide_loader();
            if (xmlhttp.responseText.length > 0)
            {
                var address = xmlhttp.responseText;
                cfn_alert("Your confession has been recorded, however it will only appear in the blockchain when you pay <span id=\"penance-amount\">" + amount + "</span> ConfessionCoins to the wallet address of:<br><br><span id=\"penance-address\">" + address + "</span><br><br>NOTE: Once payment is detected on the network, it may take up to an hour to appear on this site.  This confession will expire and be deleted in 48 hours if the payment is not received.");

                document.forms["confession-form"]["confession-tip-address"].value = '';
                document.forms["confession-form"]["confession-text"].value = '';
                $('#counter').html('500 left');
            }
        }
    }
    show_loader();

    confession = confession.substr(0, MAX_CONFESSION_SIZE);
    confession = encodeURIComponent(escape(confession));

    if ((tip_address != null) && (tip_address.length > 0))
    {
        tip_address = encodeURIComponent(escape(tip_address));
        tip_address = tip_address.substr(0, MAX_ADDRESS_SIZE);
    }

    xmlhttp.open("POST", ROOT + "script/post_confession.php", false);
    xmlhttp.setRequestHeader('Content-Type','application/x-www-form-urlencoded');
    xmlhttp.send("tip_address=" + tip_address + "&confession=" + confession + "&amount=" + amount);
}

function count_characters(field,field2,maxlimit)
{
    var countfield = document.getElementById(field2);
    if (field.value.length > maxlimit)
    {
        field.value = field.value.substring(0, maxlimit);
        return false;
    } else
    {
        var val = parseInt(maxlimit - field.value.length);
        countfield.innerHTML = val + " left";
    }
}

function show_tip_address(address)
{
    cfn_alert('To tip this confession, open the ConfessionCoin Wallet and send any amount of ConfessionCoins to:<br><br><span id="current-tip-address">' + address + '</span>');
}

function scroll_to_top()
{
    window.scrollTo(0, 0);
}

$(document).ready(
    function($)
    {
        scroll_to_top();
        if (document.forms && document.forms["confession-form"])
        {
            document.forms["confession-form"]["confession-text"].value = '';
            document.forms["confession-form"]["confession-tip-address"].value = '';
        }
    }
);


-->