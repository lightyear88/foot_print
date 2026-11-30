// Opt-in preloader for running legacy visual checks without a live database.
const { chromium } = require('playwright-core');
const { installFixtures } = require('./product-fixtures.cjs');
const launch = chromium.launch.bind(chromium);
chromium.launch = async options => {
 const browser = await launch(options);
 const newPage = browser.newPage.bind(browser);
 browser.newPage = async options => { const page = await newPage(options); await installFixtures(page.context()); return page; };
 return browser;
};
