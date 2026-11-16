// Copyright (C) 2012-present, The Authors. This program is free software: you can redistribute it and/or  modify it under the terms of the GNU Affero General Public License, version 3, as published by the Free Software Foundation. This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the GNU Affero General Public License for more details. You should have received a copy of the GNU Affero General Public License along with this program.  If not, see <http://www.gnu.org/licenses/>.

var eb = require("../eventBus");
var Handlebones = require("handlebones");
var M = require("../util/metrics");
var PolisFacebookUtils = require('../util/facebookButton');
var PostMessageUtils = require("../util/postMessageUtils");
var preloadHelper = require("../util/preloadHelper");
var template = require("../templates/vote-view.handlebars");
var Utils = require("../util/utils");
var Strings = require("../strings");
var Constants = require("../util/constants");
var $ = require("jquery");

var iOS = Utils.isIos();


function getOfficialTranslations(translations) {
  return (translations||[]).filter(function(t) {
    return t.src > 0;
  });
}
function getMatchingOfficialTranslation(translations) {
  return getOfficialTranslations(translations).filter(function(t) {
    return Utils.matchesUiLang(t.lang);
  })[0];
}

module.exports = Handlebones.ModelView.extend({
  name: "vote-view",
  template: template,
  events: {
    "click #agreeButton": "participantAgreed",
    "click #disagreeButton": "participantDisagreed",
    "click #passButton": "participantPassed",
    "click #subscribeBtn": "subscribeBtn",
    'submit #subscribeEmailForm': "subscribeBtn",

    "click #spamToggle": "spamToggle",
    "click #otToggle": "otToggle",
    "click #importantToggle": "importantToggle",
    "click #modSubmit" : "participantModerated",

    "click #facebookButtonVoteView" : "facebookClicked",
    "click #twitterButtonVoteView" : "twitterClicked",
    "click #openIDButtonVoteView" : "openIDClicked",
    "click #showTranslationButtonVoteView" : "showTranslationClicked",
    "click #hideTranslationButtonVoteView" : "hideTranslationClicked",

    "click #back_home_button": "backHomeClicked",
  },
  // App mode (phones): swipe right to agree, left to disagree. The gesture
  // moves the card through three custom properties (--swipe-x, --swipe-r,
  // --swipe-p: progress to the vote threshold); the CSS draws the tint and
  // the Agree/Disagree stamps from them. A vote, by swipe or by button,
  // sends the card off screen (flyOut) and the next render deals the new
  // card in; two decorative slivers under the card make the deck. On every
  // page load the first statement runs a short hint (CSS choreography on
  // the class swipeHint: the card nudges each way, the stamps, the tint and
  // the matching button light up) with a caption until the first vote.
  hintDone: false,
  isAppMode: function() {
    return document.body.classList.contains("appMode");
  },
  // True from the moment a card is sent away until the next render: no
  // second gesture can vote on the same statement meanwhile.
  cardBusy: false,
  swipeVars: ["--swipe-x", "--swipe-r", "--swipe-p", "--swipe-out-ms"],
  clearSwipeVars: function(el) {
    for (var i = 0; i < this.swipeVars.length; i++) { el.style.removeProperty(this.swipeVars[i]); }
  },
  // dir +1: off to the right, -1: to the left, 0: drop (pass). velocity in
  // px/ms shortens the exit. The element is not reset afterwards: the next
  // render replaces it.
  flyOut: function(dir, velocity) {
    var el = this.$("#comment_shower")[0];
    if (!el) return;
    if (el.classList.contains("swipeOut") || el.classList.contains("swipeDrop")) return;
    this.cardBusy = true;
    el.classList.remove("swipeHint", "swiping", "swipeBack");
    if (dir === 0) {
      el.classList.add("swipeDrop");
    } else {
      var width = el.offsetWidth || 1;
      var ms = Math.max(160, Math.min(360, Math.round(360 - (velocity || 0) * 120)));
      el.style.setProperty("--swipe-out-ms", ms + "ms");
      el.style.setProperty("--swipe-x", (dir * (window.innerWidth + width)) + "px");
      el.style.setProperty("--swipe-r", (dir * 18) + "deg");
      el.style.setProperty("--swipe-p", "1");
      el.classList.toggle("swipeRight", dir > 0);
      el.classList.toggle("swipeLeft", dir < 0);
      el.classList.add("swipeOut");
    }
    this.el.classList.add("dealing");
  },
  // The card comes back (the vote failed).
  restoreCard: function() {
    var el = this.$("#comment_shower")[0];
    this.cardBusy = false;
    this.el.classList.remove("dealing");
    if (!el) return;
    el.classList.remove("swipeOut", "swipeDrop", "swiping", "swipeRight", "swipeLeft", "dealIn");
    this.clearSwipeVars(el);
    el.classList.add("swipeBack");
    setTimeout(function() { el.classList.remove("swipeBack"); }, 340);
  },
  // After the render that follows a vote: the new card deals in.
  // The load-time hint is decided after the render, one tick later: the
  // first card renders in the same task that switches app mode on, so the
  // template context cannot know yet.
  maybeShowHint: function() {
    if (this.hintDone || !this.isAppMode()) return;
    var card = this.$("#comment_shower");
    if (!card.length || !this.$("#agreeButton").length || !this.$(".voteText").length) return;
    this.hintDone = true;
    card.addClass("swipeHint");
    card.append($("<p>", { "class": "swipeCaption", "aria-hidden": "true", text: Strings.swipeHint }));
  },
  afterCardRender: function() {
    var that = this;
    setTimeout(function() { that.maybeShowHint(); }, 0);
    if (!this.cardBusy) return;
    this.cardBusy = false;
    this.el.classList.remove("dealing");
    var el = this.$("#comment_shower")[0];
    if (!el || !this.isAppMode()) return;
    el.classList.add("dealIn");
    var done = function() { el.classList.remove("dealIn"); el.removeEventListener("animationend", done); };
    el.addEventListener("animationend", done);
    setTimeout(done, 400);
  },
  setupSwipe: function() {
    var that = this;
    var card = null, startX = 0, startY = 0, dx = 0, dy = 0, dragging = false, canceled = false;
    var width = 1, t0 = 0, grabTop = true, buzzed = false, raf = 0;
    function paint() {
      raf = 0;
      if (!card) return;
      var p = Math.min(1, Math.abs(dx) / (width * 0.35));
      // The card pivots the way the finger pulls it: grabbed near the
      // top it tilts with the drag, grabbed near the bottom against it.
      var r = (dx / width) * 14 * (grabTop ? 1 : -1);
      card.style.setProperty("--swipe-x", dx + "px");
      card.style.setProperty("--swipe-r", r.toFixed(2) + "deg");
      card.style.setProperty("--swipe-p", p.toFixed(3));
      card.classList.toggle("swipeRight", dx > 0);
      card.classList.toggle("swipeLeft", dx < 0);
      if (p >= 1 && !buzzed) {
        buzzed = true;
        try { if (navigator.vibrate) { navigator.vibrate(8); } } catch (e) { /* not on this device */ }
      }
    }
    this.$el.on("pointerdown", "#comment_shower", function(e) {
      if (!that.isAppMode() || that.cardBusy) return;
      if (!that.$("#agreeButton").length) return;
      if ($(e.target).closest("button, a, input, textarea, select").length) return;
      card = e.currentTarget;
      var box = card.getBoundingClientRect();
      grabTop = e.clientY < box.top + box.height / 2;
      startX = e.clientX; startY = e.clientY; dx = 0; dy = 0;
      dragging = false; canceled = false; buzzed = false; width = box.width || 1; t0 = Date.now();
      card.classList.remove("swipeHint", "swipeBack");
    });
    // On touch screens the browser claims a drag as a scroll after the first
    // move and ends the pointer events with pointercancel, even with
    // touch-action: pan-y, so the card never moved on phones. Preventing the
    // default of horizontal touch moves keeps the pointer events coming;
    // vertical moves stay native (the statement text scrolls). The listener
    // must be non-passive and not on document/body (Chrome makes those passive).
    var touchX = 0, touchY = 0;
    this.el.addEventListener("touchstart", function(e) {
      if (e.touches.length === 1) { touchX = e.touches[0].clientX; touchY = e.touches[0].clientY; }
    }, { passive: true });
    this.el.addEventListener("touchmove", function(e) {
      if (!card || canceled || e.touches.length !== 1) return;
      var tdx = e.touches[0].clientX - touchX, tdy = e.touches[0].clientY - touchY;
      if (Math.abs(tdx) > Math.abs(tdy)) { e.preventDefault(); }
    }, { passive: false });
    $(document).on("pointermove.polisSwipe", function(e) {
      if (!card || canceled) return;
      dx = e.clientX - startX; dy = e.clientY - startY;
      if (!dragging) {
        if (Math.abs(dy) > 30 && Math.abs(dy) > Math.abs(dx)) { canceled = true; return; }
        if (Math.abs(dx) < 12) return;
        dragging = true;
        card.classList.add("swiping");
      }
      e.preventDefault();
      if (!raf) { raf = window.requestAnimationFrame(paint); }
    });
    $(document).on("pointerup.polisSwipe pointercancel.polisSwipe", function() {
      if (!card) return;
      var el = card; card = null;
      if (raf) { window.cancelAnimationFrame(raf); raf = 0; }
      el.classList.remove("swiping");
      if (!dragging) return;
      dragging = false;
      var velocity = Math.abs(dx) / Math.max(1, Date.now() - t0);
      if (Math.abs(dx) >= width * 0.35 || (velocity > 0.6 && Math.abs(dx) > 60)) {
        var dir = dx > 0 ? 1 : -1;
        that.flyOut(dir, velocity);
        if (dir > 0) { that.participantAgreed(); } else { that.participantDisagreed(); }
      } else {
        el.classList.remove("swipeRight", "swipeLeft");
        that.clearSwipeVars(el);
        el.classList.add("swipeBack");
        setTimeout(function() { el.classList.remove("swipeBack"); }, 340);
      }
    });
  },
  context: function() {
    var ctx = Handlebones.ModelView.prototype.context.apply(this, arguments);
    ctx.iOS = iOS;
    ctx.customStyles = "";
    // if (ctx.txt && ctx.txt.length < 30) {
    //   ctx.customStyles += "text-align: center; ";
    // ctx.customStyles += "padding-top: 39px; ";
    //   ctx.customStyles += "font-size: 22px; ";
    // }
    ctx.email = userObject.email;
    ctx.subscribed = this.isSubscribed();
    if (ctx.created) {
      ctx.createdString = (new Date(ctx.created * 1)).toString().match(/(.*?) [0-9]+:/)[1];
    }
    ctx.s = Strings;

    var btnBg = preload.conversation.style_btn;
    if (btnBg) {
      ctx.customBtnStyles = "background-color: " + btnBg + ";";
    }
    if (Strings.direction == "rtl") {
      ctx.pMarginStyle = "margin-right: 55px;";
      ctx.floatStyle = "float:left;"  // This is a hack to fix the bug in chrome, not supporting float:inline-start and end
    } else {
      ctx.pMarginStyle = "margin-left: 55px;";
      ctx.floatStyle = "float:right;"
    }

    ctx.auth_opt_tw = preload.firstConv.auth_opt_tw;
    ctx.auth_opt_fb = preload.firstConv.auth_opt_fb;
    ctx.auth_opt_openid_computed = preload.firstConv.auth_opt_openid_computed;
    var social = ctx.social;
    var socialCtx = {
      name: Strings.anonPerson,
      img: Utils.getAnonPicUrl(),
      link: "",
      anon: true,
    };
    if (social) {
      var hasTwitter = social.screen_name;
      var hasFacebook = social.fb_name && Constants.FB_APP_ID;
      var hasOpenID = social.preferred_username;
      var hasX = social.x_name;
      if (hasFacebook) {
        socialCtx = {
          name: social.fb_name,
          img: social.fb_picture,
          link: social.fb_link,
        };
      }
      if (hasTwitter) {
        socialCtx = {
          name: social.name,
          img: social.profile_image_url_https,
          link: "https://twitter.com/" + social.screen_name,
          screen_name: social.screen_name,
        };
      }
      if (hasOpenID) {
        socialCtx = {
          name: social.name,
          img: "OPENID_PROFILE",
          link: "OPENID_LINK",
          preferred_username: social.preferred_username,
        };
      }
      if (hasX) {
        socialCtx = {
          name: social.x_name,
          img: social.x_profile_image_url,
        };
      }

    }
    ctx.social = socialCtx;
    ctx.noModSet = !ctx.spamOn && !ctx.otOn && !ctx.importantOn;
	// EF: This was removed to ensure GDPR compatibility 
    // ctx.canSubscribe = !!preload.firstPtpt || this.votesByMe.size() > 0;
    // ctx.canSubscribe = ctx.canSubscribe && Utils.userCanSeeSubscribePrompt();
	ctx.canSubscribe = false ;
    ctx.needSocial = this.model.get("needSocial");

    if (ctx.showTranslation && ctx.translations && ctx.translations.length) {
      ctx.translationTxt = ctx.translations[0].txt;
      ctx.translationLang = ctx.translations[0].lang;
      ctx.translationSrc = ctx.translations[0].src;
    }
    if (!ctx.showTranslation && ctx.lang && !Utils.matchesUiLang(ctx.lang) && ctx.translations && ctx.translations.length) {
      ctx.showShowTranslationButton = true;
    }
    if (ctx.showTranslation && ctx.translationTxt && ctx.lang && !Utils.matchesUiLang(ctx.lang) && ctx.translations && ctx.translations.length) {
      ctx.showHideTranslationButton = true;
    }

    var officialTranslation = null;
    if (ctx.showOfficialTranslation) {
      // && ctx.translationSrc !== -1) {
      officialTranslation = getMatchingOfficialTranslation(ctx.translations);
      ctx.txt = officialTranslation.txt;
      ctx.lang = officialTranslation.lang;
    }

    if (officialTranslation) {
      ctx.isUnofficialTranslation = false;
      ctx.showTranslationButton = Strings.showTranslationButton;
    } else if (ctx.translations && ctx.translations.length > 0) {
      ctx.isUnofficialTranslation = true;
      ctx.showTranslationButton = Strings.showTranslationButton;
      ctx.thirdPartyTranslationDisclaimer = Strings.thirdPartyTranslationDisclaimer;
    }
    // if comment has correct language don't show translation or buttons
    if ((ctx.showTranslation || officialTranslation) &&
        ctx.lang &&
        Utils.matchesUiLang(ctx.lang)) {
      ctx.showTranslation = false;
      delete ctx.translationTxt;
      delete ctx.translationLang;
      delete ctx.translationSrc;
      ctx.showShowTranslationButton = false;
      ctx.showHideTranslationButton = false;
    }

    // if (ctx.userHasVotedThisSession) {
    //   // console.log('showHereIsNextStatement' + this.$el.parent().parent().attr('id'));
    //   ctx.showHereIsNextStatement = true;
    // }

    var remaining = ctx.remaining;
    if (remaining > 100) {
      remaining = "100+";
    }
    ctx.remainingString = Strings.comments_remaining.replace("{{num_comments}}", remaining);
    ctx.remainingStringScreenReader = Strings.comments_remaining2.replace("{{num_comments}}", remaining);
    return ctx;
  },

  showTranslationClicked: function(e) {
    e.preventDefault();
    this.model.set({
      showTranslation: true,
    });
    this.serverClient.put_participants_extended({
      show_translation_activated: true,
    });
  },

  hideTranslationClicked: function(e) {
    e.preventDefault();
    this.model.set({
      showTranslation: false,
    });
    this.serverClient.put_participants_extended({
      show_translation_activated: false,
    });
  },

  facebookClicked: function(e) {
    e.preventDefault();
    var that = this;
    M.addAndSend(M.VOTE_SUBMIT_FB_INIT);
    PolisFacebookUtils.connect().then(function() {
      M.addAndSend(M.VOTE_SUBMIT_FB_OK);
      // wait a bit for new cookies to be ready, or something, then submit comment.
      setTimeout(function() {
        that.onAuthSuccess();
        // CurrentUserModel.update();
      }, 100);
    }, function(err) {
      M.addAndSend(M.VOTE_SUBMIT_FB_ERR);
      // alert("facebook error");
    });
  },
  twitterClicked: function(e) {
    var that = this;
    e.preventDefault();

    eb.on(eb.twitterConnectedVoteView, function() {
      M.addAndSend(M.VOTE_SUBMIT_TW_OK);
      // wait a bit for new cookies to be ready, or something, then submit comment.
      setTimeout(function() {
        that.onAuthSuccess();
        // CurrentUserModel.update();
      }, 100);
    });

    M.addAndSend(M.VOTE_SUBMIT_TW_INIT);

    // open a new window where the twitter auth screen will show.
    // that window will redirect back to a simple page that calls window.opener.twitterStatus("ok")
    var params = 'location=0,status=0,width=800,height=400';
    window.open(document.location.origin + "/api/v3/twitterBtn?owner=false&dest=/twitterAuthReturn/VoteView", 'twitterWindow', params);
  },

  openIDClicked: function(e) {
    var that = this;
    e.preventDefault();

    eb.on(eb.twitterConnectedVoteView, function() {
      M.addAndSend(M.VOTE_SUBMIT_OPENID_OK);
      // wait a bit for new cookies to be ready, or something, then submit comment.
      setTimeout(function() {
        that.onAuthSuccess();
        // CurrentUserModel.update();
      }, 100);
    });

    M.addAndSend(M.VOTE_SUBMIT_OPENID_INIT);

    // open a new window where the twitter auth screen will show.
    // that window will redirect back to a simple page that calls window.opener.twitterStatus("ok")
    // var params = 'location=0,status=0,width=800,height=400';
    // window.open(document.location.origin + "/api/v3/openidBtn?owner=false&dest=/openidAuthReturn/VoteView", 'openIDWindow', params);

    var dest = window.location.pathname + window.location.hash;
    window.location = "/api/v3/openidBtn?dest=" + dest;
  },

  backHomeClicked: function(e) {
    window.location = Strings.homeURL || Strings.logoURL;
  },

  spamToggle: function() {
    this.model.set({
      spamOn: !this.model.get("spamOn"),
      otOn: false,
      importantOn: false,
    });
  },
  otToggle: function() {
    this.model.set({
      spamOn: false,
      otOn: !this.model.get("otOn"),
      importantOn: false,
    });
  },
  importantToggle: function() {
    this.model.set({
      spamOn: false,
      otOn: false,
      importantOn: !this.model.get("importantOn"),
    });
  },

  animateOut: function() {
    // Animating opacity directly instead of jQuery's fadeOut because we don't want display:none at the end.
    // The swipe stamps keep their CSS opacity.
    this.$el.children().children().not(".swipeStamp").animate({
      opacity: 0
    }, 200);
  },
  animateIn: function() {
    this.$el.children().children().not(".swipeStamp").animate({
      opacity: 1
    }, 200);
  },
  showMod: function() {
    this.model.set("shouldMod", true);
  },
  initialize: function(options) {
    Handlebones.ModelView.prototype.initialize.apply(this, arguments);
    eb.on(eb.exitConv, cleanup);

    function cleanup() {
      //alert('cleanup');
      eb.off(eb.exitConv, cleanup);
    }
    var serverClient = this.serverClient = options.serverClient;
    var votesByMe = this.votesByMe = options.votesByMe;
    var thatView = this;
    this.setupSwipe();
    eb.on(eb.vote, function onFirstVote() { thatView.hintDone = true; eb.off(eb.vote, onFirstVote); });
    var votesByMeFetched = $.Deferred();
    votesByMeFetched.then(function() {
      if (votesByMe.size() > 0) {
        eb.trigger(eb.interacted);
      }
    });
    this.conversationModel = options.conversationModel;

    var is_public = options.is_public;
    var conversation_id = this.conversation_id = options.conversation_id;
    this.pid = options.pid;
    this.isSubscribed = options.isSubscribed;

    if (Utils.isDemoMode()) {
      votesByMeFetched.resolve();
    }
    votesByMe.on("sync", votesByMeFetched.resolve);


    var that = this;
    var waitingForComments = true;
    var commentPollInterval = 5 * 1000;

    function pollForComments(optionalPromiseForPreExisingNextCommentCall) {
      if (waitingForComments && !Utils.isHidden()) {
        getNextAndShow(optionalPromiseForPreExisingNextCommentCall);
      } else {
        // try to try again later
        setTimeout(pollForComments, commentPollInterval);
      }
    }

    function showComment(model) {

      var savedState = {
        showTranslation: that.model.get("showTranslation"),
        empty: false,
        shouldMod: false,
      };

      var t = getMatchingOfficialTranslation(model.translations);
      if (t) {
        savedState.showOfficialTranslation = true;
      }

      that.model.clear({
        silent: true
      });
      that.model.set(_.extend(savedState, model));
      that.render();
      that.trigger("showComment");
      waitingForComments = false;
    }

    function getNextAndShow(optionalPromiseForPreExisingNextCommentCall) {

      var params = {};
      if (that.model && that.model.get("tid")) {
        params.notTid = that.model.get("tid");
      }
      var promise = optionalPromiseForPreExisingNextCommentCall || serverClient.getNextComment(params);
      promise.then(function(c) {
        var emailEl = that.$(".email");
        var email = emailEl.val() || emailEl.is(":focus");
        if (!email) { // Don't clobber view if user is writing an email
          if (!that.conversationModel.get("is_active")) {
            showClosedConversationNotice();
          } else if (c && c.txt) {
            showComment(c);
          } else {
            showEmpty();
          }
        }
        setTimeout(pollForComments, commentPollInterval);
      }, function(err) {
        setTimeout(pollForComments, commentPollInterval);
      });
    }

    function onFail(err) {
      if (that.isAppMode()) { that.restoreCard(); } else { this.animateIn(); }
      console.error(err);

      if (!Utils.cookiesEnabled()) {
        // TODO send GA event
        alert("Sorry, voting requires cookies to be enabled. If you do enable cookies, be sure to reload the page after.");
      } else if (err && err.responseText === "polis_err_conversation_is_closed") {
        alert("This conversation is closed. No further voting is allowed.");
      } else if (err && err.responseText === "polis_err_post_votes_social_needed") {
        that.model.set({
          needSocial: true,
        });
      } else {
        alert("Apologies, your vote failed to send. Please check your connection and try again.");
      }
    }

    function onVote(result) {
      eb.trigger(eb.vote, this.mostRecentVoteType);
      eb.trigger(eb.interacted);
      setTimeout(PostMessageUtils.postVoteEvent);

      if (result.shouldMod) {
        this.showMod(); // result of mod should include a nextComment property.
      } else if (result.nextComment) {
        showComment(result.nextComment);
      } else {
        showEmpty();
      }
      this.animateIn();

      // this.model.set({
      //   userHasVotedThisSession: true,
      // });
      this.$("#hereIsNextStatementLabel").show();

      // Fix for stuck hover effects for touch events.
      // Remove when this is fix is accepted
      // https://github.com/twbs/bootstrap/issues/12832
      this.$(".btn-vote").blur();
    }

    function showClosedConversationNotice() {
      that.model.clear({
        silent: true
      });
      that.model.set({
        empty: true,
        txt1: Strings.convIsClosed,
        txt2: Strings.noMoreVotingAllowed,
      });
      that.render();
    }

    function showEmpty() {
      $.when(
        preloadHelper.firstVotesByMePromise,
        preloadHelper.firstPtptPromise
      ).then(_.defer(function() {

        var userHasVoted = !!votesByMe.size() ||
          (preload.firstVotesByMe && preload.firstVotesByMe.length) ||
          (preload.firstPtpt && preload.firstPtpt.vote_count > 0);


        waitingForComments = true;
        // pollForComments();
        var ucw = Utils.userCanWrite();
        var message1;
        var message2;
        if (userHasVoted) {
          message1 = Strings.noCommentsYouVotedOnAll;
          if (ucw) {
            message2 = Strings.noCommentsTryWritingOne;
          }
        } else {
          message1 = Strings.noCommentsYet;
          if (is_public) {
            message2 = Strings.noCommentsYetSoInvite;
          } else if (ucw) {
            message2 = Strings.noCommentsYetSoWrite;
          }
        }

        // TODO show some indication of whether they should wait around or not (how many active users there are, etc)
        that.model.clear({
          silent: true
        });
        that.model.set({
          empty: true,
          txt1: message1,
          txt2: message2,
          returnHome: Strings.returnHome,
          logoURL: Strings.logoURL
        });
        that.render();
      }));
    }

    this.onButtonClicked = function() {
      if (that.isAppMode()) {
        var t = this.mostRecentVoteType;
        that.flyOut(t === "pass" ? 0 : (t === "disagree" ? -1 : 1), 0);
      } else {
        this.animateOut();
      }
    };
    this.starBtn = function(e) {
      var starred = !that.model.get("starred");

      that.model.set("starred", starred);
      if (starred) {
        $("#starredLabel").fadeIn(200);
        setTimeout(function() {
          $("#starredLabel").fadeOut(600);
        }, 1500);
      }
    };
    this.subscribeBtn = function(e) {
      var that = this;
      var email = this.$(".email").val() || preload.firstUser.email;
      serverClient.convSub({
        type: 1, // 1 for email
        email: email,
        conversation_id: conversation_id
      }).then(function() {
        userObject.email = that.$(".email").val(); // TODO this is kinda crappy
        that.isSubscribed(1); // TODO this is totally crappy
        that.$(".email").val("");
        that.model.set("foo", Math.random()); // trigger render
        // alert("you have subscribed");
      }, function(err) {
        alert(Strings.notificationsSubscribeErrorAlert);
        console.error(err);
      });
      return false;
    };
    this.getWeight = function() {
      if ($("#weight_low").prop("checked")) {
        return -1;
      } else if ($("#weight_high").prop("checked")) {
        return 1;
      }
      return 0;
    };
    this.participantAgreed = function(e) {
      this.mostRecentVoteType = "agree";
      var tid = this.model.get("tid");
      var starred = this.model.get("starred");
      if (!starred) {
        starred = void 0; // don't bother sending up false, no need to put a vote value of 0 in the db.
      }
      this.wipVote = {
        vote: -1,
        conversation_id: conversation_id,
        weight: this.getWeight(),
        tid: tid
      };
      serverClient.addToVotesByMe(this.wipVote);
      this.onButtonClicked();
      serverClient.agree(tid, starred, this.wipVote.weight)
        .then(onVote.bind(this), onFail.bind(this));
    };
    this.participantDisagreed = function() {
      this.mostRecentVoteType = "disagree";
      var tid = this.model.get("tid");
      var starred = this.model.get("starred");
      this.wipVote = {
        vote: 1,
        conversation_id: conversation_id,
        weight: this.getWeight(),
        tid: tid
      };
      serverClient.addToVotesByMe(this.wipVote);
      this.onButtonClicked();
      serverClient.disagree(tid, starred, this.wipVote.weight)
        .then(onVote.bind(this), onFail.bind(this));
    };
    this.participantPassed = function() {
      this.mostRecentVoteType = "pass";
      var tid = this.model.get("tid");
      var starred = this.model.get("starred");
      this.wipVote = {
        vote: 0,
        conversation_id: conversation_id,
        weight: this.getWeight(),
        tid: tid
      };
      serverClient.addToVotesByMe(this.wipVote);
      this.onButtonClicked();
      serverClient.pass(tid, starred, this.wipVote.weight)
        .then(onVote.bind(this), onFail.bind(this));
    };

    this.participantModerated = function(e) {
      var tid = this.model.get("tid");
      serverClient.mod(tid, {
        spam: this.model.get("spamOn"),
        offtopic: this.model.get("otOn"),
        important: this.model.get("importantOn"),
      }).then(onVote.bind(this), onFail.bind(this));
    };

    this.participantStarred = function() {
      var tid = this.model.get("tid");
      serverClient.addToVotesByMe({
        participantStarred: true,
        vote: -1,
        conversation_id: conversation_id,
        tid: tid
      });
      this.onButtonClicked();
      $.when(serverClient.star(tid), serverClient.agree(tid))
        .then(onVote.bind(this), onFail.bind(this));
    };
    this.participantTrashed = function() {
      var tid = this.model.get("tid");
      this.onButtonClicked();
      serverClient.trash(tid)
        .then(onVote.bind(this), onFail.bind(this));
    };


    this.onAuthSuccess = function() {

      if (!this.wipVote) {
        alert(1);
        return;
      }
      var starred = this.model.get("starred");
      var weight = 0;

      var tid = this.wipVote.tid;

      function reloadPage() {
        eb.trigger(eb.reload);
      }
      function onFailAfterAuth () {
        alert(2);
      }

      if (this.wipVote.vote === -1) {
        serverClient.agree(tid, starred, weight)
          .then(reloadPage, onFailAfterAuth);
      } else if (this.wipVote.vote === 0) {
        serverClient.pass(tid, starred, weight)
          .then(reloadPage, onFailAfterAuth);
      } else if (this.wipVote.vote === 1) {
        serverClient.disagree(tid, starred, weight)
          .then(reloadPage, onFailAfterAuth);
      } else {
        alert(3);
      }
    };

    pollForComments(options.firstCommentPromise); // call immediately using a promise for the first comment (latency reduction hack)
    this.listenTo(this, "render", this.afterCardRender);
    this.listenTo(this, "rendered", function() {
      // this.$("#agreeButton").tooltip({
      //   title: "This comment represents my opinion",
      //   placement: "right",
      //   delay: { show: 500, hide: 0 },
      //   container: "body"
      // });
      // this.$("#disagreeButton").tooltip({
      //   title: "This comment does not represent my opinion",
      //   placement: "top",
      //   delay: { show: 500, hide: 0 }
      // });
      this.$("#passButton").tooltip({
        title: "'No reaction', or 'I am unsure'",
        placement: "top",
        delay: {
          show: 500,
          hide: 0
        }
      });
      this.$("#trashButton").tooltip({
        title: "This comment is irrelevant and/or abusive",
        placement: "top",
        delay: {
          show: 500,
          hide: 0
        }
      });


    });
  }
});
