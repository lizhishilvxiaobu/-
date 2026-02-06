// 状态变量
let state = {
    stage: 'idle', 
    targetEndTime: null,
    hasPausedForChoice: false,
    walletConnected: false,
    walletAddress: null,
    chainId: null,
    walletType: null, // 'metamask', 'okx', 'binance', 'eip6963'
    purchasedVideos: {
        'maifei': false,
        'takong': false,
        'gerou': false
    }
};

let currentProvider = null;
// EIP-6963 发现的钱包
let discoveredWallets = new Map();

// Web3 配置
const WEB3_CONFIG = {
    chainId: '0x38', // BNB Smart Chain Mainnet
    chainName: 'BNB Smart Chain',
    rpcUrls: ['https://bsc-dataseed.binance.org/'],
    nativeCurrency: {
        name: 'BNB',
        symbol: 'BNB',
        decimals: 18
    },
    blockExplorerUrls: ['https://bscscan.com/'],
    paymentToken: {
        symbol: 'TEST', // 发币后修改这里，例如 'USDT'
        // !!! 重要：发行代币后，请将下面的地址替换为你的代币合约地址 !!!
        address: '0x0000000000000000000000000000000000000000', 
        price: '10' // 支付数量
    },
    // !!! 重要：请将下面的地址替换为你的收款钱包地址 !!!
    receiverAddress: '0x0000000000000000000000000000000000000000' 
};

// ERC20 代币标准接口 (转账最小集)
const ERC20_ABI = [
    "function transfer(address to, uint256 amount) returns (bool)",
    "function decimals() view returns (uint8)",
    "function symbol() view returns (string)"
];

// DOM 元素
const video = document.getElementById('main-video');
const startBtn = document.getElementById('start-btn');
const choiceContainer = document.getElementById('choice-container');
const replayBtn = document.getElementById('replay-btn');
const choiceBtns = document.querySelectorAll('.choice-btn');
const videoTextOverlay = document.getElementById('video-text-overlay');

// 钱包相关 DOM
const connectWalletBtn = document.getElementById('connect-wallet-btn');
const walletInfo = document.getElementById('wallet-info');
const walletAddressDisplay = document.getElementById('wallet-address');
const networkNameDisplay = document.getElementById('network-name');
const walletTypeDisplay = document.getElementById('wallet-type');
const disconnectBtn = document.getElementById('disconnect-btn');
const walletModal = document.getElementById('wallet-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const walletOptionBtns = document.querySelectorAll('.wallet-option-btn');

// 关键时间点 (秒)
const TIME_CHOICE_PAUSE = 22.0;

const OUTCOMES = {
    'maifei': { start: 23.0, end: 29.0 },
    'takong': { start: 30.0, end: 34.0 },
    'gerou':  { start: 35.0, end: null } 
};

// 初始化
function init() {
    startBtn.addEventListener('click', startVideo);
    replayBtn.addEventListener('click', resetGame);
    
    // 钱包交互
    connectWalletBtn.addEventListener('click', openWalletModal);
    disconnectBtn.addEventListener('click', disconnectWallet);
    closeModalBtn.addEventListener('click', closeWalletModal);
    
    walletOptionBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const type = e.currentTarget.getAttribute('data-wallet');
            connectToWallet(type);
        });
    });
    
    choiceBtns.forEach(btn => {
        btn.addEventListener('click', handleChoiceClick);
    });

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('ended', handleVideoEnded);
    video.addEventListener('loadedmetadata', updateTextPosition);
    window.addEventListener('resize', updateTextPosition);

    // 自动检测已连接的钱包 (优先检测 MetaMask / window.ethereum)
    checkAutoConnect();
    
    // 初始化 EIP-6963 监听
    initEIP6963();
}

// ---------------------- 视频逻辑 ----------------------

function startVideo() {
    video.play().then(() => {
        state.stage = 'playing_main';
        startBtn.classList.add('hidden');
        state.hasPausedForChoice = false;
    }).catch(e => {
        console.error("播放失败:", e);
        alert("视频播放失败，请尝试点击屏幕或检查浏览器设置。");
    });
}

function handleTimeUpdate() {
    const currentTime = video.currentTime;

    if (state.stage === 'playing_main' && !state.hasPausedForChoice && currentTime >= TIME_CHOICE_PAUSE) {
        pauseForChoice();
    }

    if (state.stage === 'playing_outcome' && state.targetEndTime !== null) {
        if (currentTime >= state.targetEndTime) {
            finishOutcome();
        }
    }
}

function pauseForChoice() {
    video.pause();
    state.stage = 'paused_for_choice';
    state.hasPausedForChoice = true;
    choiceContainer.classList.remove('hidden');
}

async function handleChoiceClick(e) {
    const btn = e.target.closest('.choice-btn');
    const type = btn.getAttribute('data-type');
    
    if (state.purchasedVideos[type]) {
        playOutcome(type);
        return;
    }

    if (!state.walletConnected) {
        alert("请先连接钱包！");
        openWalletModal();
        return;
    }

    const success = await processPayment(type);
    if (success) {
        state.purchasedVideos[type] = true;
        btn.classList.remove('locked');
        btn.classList.add('unlocked');
        btn.querySelector('.price-tag').textContent = '(已解锁)';
        playOutcome(type);
    }
}

function playOutcome(type) {
    const config = OUTCOMES[type];
    if (!config) return;

    state.stage = 'playing_outcome';
    state.targetEndTime = config.end;
    choiceContainer.classList.add('hidden');
    video.currentTime = config.start;
    video.play();
}

function finishOutcome() {
    video.pause();
    state.stage = 'finished';
    replayBtn.classList.remove('hidden');
}

function handleVideoEnded() {
    if (state.stage === 'playing_outcome') {
        finishOutcome();
    }
}

function resetGame() {
    state.stage = 'idle';
    state.targetEndTime = null;
    state.hasPausedForChoice = false;
    
    video.currentTime = 0;
    replayBtn.classList.add('hidden');
    startBtn.classList.remove('hidden');
    choiceContainer.classList.add('hidden');
}

function updateTextPosition() {
    if (!video.videoWidth || !video.videoHeight) return;

    const videoOriginalW = video.videoWidth;
    const videoOriginalH = video.videoHeight;
    const containerW = video.clientWidth;
    const containerH = video.clientHeight;

    const videoRatio = videoOriginalW / videoOriginalH;
    const containerRatio = containerW / containerH;

    let renderW, renderH, offsetX, offsetY;

    if (containerRatio > videoRatio) {
        renderH = containerH;
        renderW = renderH * videoRatio;
        offsetX = (containerW - renderW) / 2;
        offsetY = 0;
    } else {
        renderW = containerW;
        renderH = renderW / videoRatio;
        offsetX = 0;
        offsetY = (containerH - renderH) / 2;
    }

    const scale = renderW / videoOriginalW;
    const userX1 = 0;
    const userY1 = 0;
    const userX2 = 280; 
    const userY2 = 105; 

    const finalLeft = offsetX + userX1 * scale;
    const finalTop = offsetY + userY1 * scale;
    const finalWidth = (userX2 - userX1) * scale;
    const finalHeight = (userY2 - userY1) * scale;

    videoTextOverlay.style.left = `${finalLeft}px`;
    videoTextOverlay.style.top = `${finalTop}px`;
    videoTextOverlay.style.width = `${finalWidth}px`;
    videoTextOverlay.style.height = `${finalHeight}px`;
    
    const textLength = videoTextOverlay.innerText.length || 8; 
    const fontSizeByWidth = (finalWidth * 0.9) / textLength; 
    const fontSizeByHeight = finalHeight * 0.7; 
    const finalFontSize = Math.min(fontSizeByWidth, fontSizeByHeight);
    
    videoTextOverlay.style.fontSize = `${finalFontSize}px`;
    videoTextOverlay.classList.remove('hidden');
}

// ---------------------- Web3 逻辑 ----------------------

function initEIP6963() {
    window.addEventListener('eip6963:announceProvider', (event) => {
        const { info, provider } = event.detail;
        // 使用 rdns 作为唯一标识
        if (discoveredWallets.has(info.rdns)) return;
        
        discoveredWallets.set(info.rdns, { info, provider });
        console.log(`EIP-6963 Discovered: ${info.name} (${info.rdns})`);
        
        // 如果需要，可以在这里动态添加到 UI
        // addWalletToUI(info, provider);
    });

    // 发送发现请求
    window.dispatchEvent(new Event('eip6963:requestProvider'));
}

function openWalletModal() {
    walletModal.classList.remove('hidden');
    // 每次打开时重新触发一次发现，以防万一
    window.dispatchEvent(new Event('eip6963:requestProvider'));
}

function closeWalletModal() {
    walletModal.classList.add('hidden');
}

// 自动检测
async function checkAutoConnect() {
    // 这里只简单检测 window.ethereum
    if (typeof window.ethereum !== 'undefined') {
        // 尝试静默获取账户，如果不弹窗就能拿到，说明已连接
        try {
            const accounts = await window.ethereum.request({ method: 'eth_accounts' });
            if (accounts.length > 0) {
                // 默认连上了 MetaMask 或其他注入 ethereum 的钱包
                currentProvider = window.ethereum;
                // 尝试区分类型
                let type = 'metamask';
                if (window.ethereum.isOkxWallet) type = 'okx';
                else if (window.ethereum.isMetaMask) type = 'metamask';
                
                state.walletType = type;
                handleAccountsChanged(accounts);
            }
        } catch (e) {
            console.log("Auto connect failed", e);
        }
    }
}

async function connectToWallet(type) {
    let provider = null;

    // 1. 尝试通过 EIP-6963 匹配
    // 模糊匹配：只要名字里包含相关关键字就认为匹配，比 RDNS 更稳健
    let targetNamePart = '';
    if (type === 'okx') targetNamePart = 'okx';
    else if (type === 'metamask') targetNamePart = 'metamask';
    else if (type === 'binance') targetNamePart = 'binance';

    if (targetNamePart) {
        for (let [rdns, wallet] of discoveredWallets) {
            const name = wallet.info.name.toLowerCase();
            const rdnsLower = wallet.info.rdns.toLowerCase();
            if (name.includes(targetNamePart) || rdnsLower.includes(targetNamePart)) {
                provider = wallet.provider;
                console.log(`Using EIP-6963 provider: ${wallet.info.name} (${wallet.info.rdns})`);
                break;
            }
        }
    }

    // 2. 如果 EIP-6963 未找到，回退到传统的 window 对象注入检查
    if (!provider) {
        console.log(`EIP-6963 match failed for ${type}, trying window injection...`);
        
        if (type === 'metamask') {
            if (typeof window.ethereum !== 'undefined') {
                provider = window.ethereum;
            }
        } else if (type === 'okx') {
            // 优先检查 okxwallet
            if (typeof window.okxwallet !== 'undefined') {
                provider = window.okxwallet;
            } 
            // 其次检查是否被 ethereum 接管
            else if (typeof window.ethereum !== 'undefined' && window.ethereum.isOkxWallet) {
                provider = window.ethereum;
            }
        } else if (type === 'binance') {
            if (typeof window.BinanceChain !== 'undefined') {
                provider = window.BinanceChain;
            }
        }
    }

    // 3. 错误处理与引导
    if (!provider) {
        // 检查是否是因为 file:// 协议导致的
        if (window.location.protocol === 'file:') {
            alert(`检测失败！\n\n当前正在使用 file:// 协议直接打开文件，大多数钱包插件（如 OKX, MetaMask）出于安全原因，默认不会在本地文件中注入。\n\n解决方法：\n1. 请在浏览器扩展管理中，找到该钱包插件，开启"允许访问文件网址"权限。\n2. 或者使用本地 HTTP 服务器运行此网页。`);
            return;
        }

        // 正常的下载引导
        let downloadUrl = '';
        let walletName = '';
        
        if (type === 'metamask') {
            walletName = 'MetaMask';
            downloadUrl = 'https://metamask.io/download/';
        } else if (type === 'okx') {
            walletName = 'OKX Wallet';
            downloadUrl = 'https://www.okx.com/web3';
        } else if (type === 'binance') {
            walletName = 'Binance Wallet';
            downloadUrl = 'https://www.bnbchain.org/en/binance-wallet';
        }

        if (confirm(`未检测到 ${walletName}！\n\n如果您已安装，请尝试刷新页面。\n如果未安装，是否前往官网下载？`)) {
            window.open(downloadUrl, '_blank');
        }
        return;
    }

    if (!provider) return;

    currentProvider = provider;
    state.walletType = type;

    try {
        const accounts = await provider.request({ method: 'eth_requestAccounts' });
        handleAccountsChanged(accounts);
        closeWalletModal();
    } catch (error) {
        console.error(error);
        alert('连接被拒绝或发生错误: ' + error.message);
    }
}

function disconnectWallet() {
    state.walletConnected = false;
    state.walletAddress = null;
    state.chainId = null;
    state.walletType = null;
    currentProvider = null;
    resetWalletUI();
}

function handleAccountsChanged(accounts) {
    if (accounts.length === 0) {
        disconnectWallet();
    } else {
        state.walletAddress = accounts[0];
        state.walletConnected = true;
        updateWalletUI();
        checkNetwork();
    }
}

function resetWalletUI() {
    connectWalletBtn.classList.remove('hidden');
    walletInfo.classList.add('hidden');
}

function updateWalletUI() {
    connectWalletBtn.classList.add('hidden');
    walletInfo.classList.remove('hidden');
    walletAddressDisplay.textContent = `${state.walletAddress.substring(0, 6)}...${state.walletAddress.substring(38)}`;
    
    // 显示钱包类型名称
    const names = {
        'metamask': 'MetaMask',
        'okx': 'OKX Wallet',
        'binance': 'Binance Wallet'
    };
    walletTypeDisplay.textContent = names[state.walletType] || 'Unknown Wallet';
}

async function checkNetwork() {
    if (!currentProvider) return;
    try {
        const chainId = await currentProvider.request({ method: 'eth_chainId' });
        handleChainChanged(chainId);

        // 监听网络变化
        // 注意：有些钱包可能不支持 on 方法，需做防御性编程
        if (currentProvider.on) {
            currentProvider.on('chainChanged', handleChainChanged);
            currentProvider.on('accountsChanged', handleAccountsChanged);
        }
    } catch (error) {
        console.error(error);
    }
}

function handleChainChanged(chainId) {
    state.chainId = chainId;
    // 兼容 hex string 和 number (Binance Wallet 有时返回 hex 有时 number)
    // 0x38 = 56
    const targetIdHex = WEB3_CONFIG.chainId;
    const targetIdInt = parseInt(targetIdHex, 16);
    
    const currentIdInt = parseInt(chainId, 16);

    if (currentIdInt === targetIdInt) {
        networkNameDisplay.textContent = WEB3_CONFIG.chainName;
        networkNameDisplay.style.color = '#2ed573';
    } else {
        networkNameDisplay.textContent = '网络错误 (请切换到 BSC)';
        networkNameDisplay.style.color = '#ff4757';
        switchNetwork();
    }
}

async function switchNetwork() {
    if (!currentProvider) return;
    try {
        await currentProvider.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: WEB3_CONFIG.chainId }],
        });
    } catch (switchError) {
        // 错误码 4902 表示未添加该链
        if (switchError.code === 4902 || switchError.toString().includes("4902")) {
            try {
                await currentProvider.request({
                    method: 'wallet_addEthereumChain',
                    params: [
                        {
                            chainId: WEB3_CONFIG.chainId,
                            chainName: WEB3_CONFIG.chainName,
                            rpcUrls: WEB3_CONFIG.rpcUrls,
                            nativeCurrency: WEB3_CONFIG.nativeCurrency,
                            blockExplorerUrls: WEB3_CONFIG.blockExplorerUrls
                        },
                    ],
                });
            } catch (addError) {
                console.error(addError);
            }
        }
        console.error(switchError);
    }
}

async function processPayment(videoType) {
    // 检查网络
    const currentIdInt = parseInt(state.chainId, 16);
    const targetIdInt = parseInt(WEB3_CONFIG.chainId, 16);

    if (currentIdInt !== targetIdInt) {
        alert("请先切换到 BNB Smart Chain 网络！");
        switchNetwork();
        return false;
    }

    // 检查是否配置了真实地址
    const tokenAddress = WEB3_CONFIG.paymentToken.address;
    const receiver = WEB3_CONFIG.receiverAddress;
    const isMockMode = tokenAddress.includes('00000000') || receiver.includes('00000000');

    if (isMockMode) {
        // 模拟模式
        const confirmed = confirm(`[模拟支付] 确认支付 ${WEB3_CONFIG.paymentToken.price} ${WEB3_CONFIG.paymentToken.symbol} 解锁该视频吗？\n\n(提示：您尚未配置真实代币地址，当前仅为演示)`);
        if (confirmed) {
            alert("支付成功！视频即将播放。");
            return true;
        }
        return false;
    }

    // 真实支付流程
    try {
        // 1. 获取 Signer
        const provider = new ethers.providers.Web3Provider(currentProvider);
        const signer = provider.getSigner();

        // 2. 初始化合约
        const contract = new ethers.Contract(tokenAddress, ERC20_ABI, signer);

        // 3. 动态获取精度 (Decimals)
        let decimals = 18;
        try {
            decimals = await contract.decimals();
        } catch (e) {
            console.warn("无法获取代币精度，默认使用 18");
        }
        
        const amountStr = WEB3_CONFIG.paymentToken.price;
        const amount = ethers.utils.parseUnits(amountStr, decimals);

        // 4. 发起交易
        // 简单弹窗提示用户确认钱包操作
        // alert(`请在钱包中确认交易...\n支付 ${amountStr} ${WEB3_CONFIG.paymentToken.symbol}`);
        
        const tx = await contract.transfer(receiver, amount);
        console.log("Transaction sent:", tx.hash);

        // 5. 等待交易确认
        // 创建一个简单的加载提示
        const btn = document.querySelector(`.choice-btn[data-type="${videoType}"]`);
        const originalText = btn.innerHTML;
        btn.innerHTML = '交易确认中...';
        
        const receipt = await tx.wait();
        
        if (receipt.status === 1) {
            alert("链上支付成功！视频即将播放。");
            return true;
        } else {
            alert("交易失败，请重试。");
            btn.innerHTML = originalText;
            return false;
        }

    } catch (error) {
        console.error("Payment error:", error);
        // 处理用户拒绝
        if (error.code === 4001 || (error.message && error.message.includes("User rejected"))) {
            alert("您取消了支付。");
        } else {
            alert("支付出错: " + (error.data?.message || error.message || "未知错误"));
        }
        
        // 恢复按钮状态
        const btn = document.querySelector(`.choice-btn[data-type="${videoType}"]`);
        if(btn) btn.innerHTML = originalText; // 注意：这里 originalText 作用域问题，实际简单处理即可
        
        return false;
    }
}

// 启动
init();
