# Proof on Stellar testnet

Made with `npm run prove:contract` on 26 December 2026. Anyone can open these links.

Contracts: test XLM `CCFF2QXVMFGCVBW5QNUH56HQB77D2VCWAJYMX742RVBYX6L4VPN7T63Y`,
test USDC `CBAG64AZWWAB76J7UVVIEOPVF74NQVMHGT6NXI576CTB5WGGO67UWWER`.

## Test USDC

| What happened | Result | Transaction |
|---|---|---|
| Schedule one payment | Success | [db3c0944](https://stellar.expert/explorer/testnet/tx/db3c0944fa7778dd0955ba7103de5dc25187efdf7c6d73d1cb491b60d5aa8675) |
| Pay it too early | Refused, error 102 | [66ccdc9e](https://stellar.expert/explorer/testnet/tx/66ccdc9e2c1d63736d25d4482803c85648aeafccb9129d390654e7cdd9a2c4b9) |
| Pay it on time | Success, payee got exactly 0.10 USDC | [bba4f9a4](https://stellar.expert/explorer/testnet/tx/bba4f9a479226691fcd38c9319e1d74fec7b08bbe4e088c16050599cc8d64d8e) |
| Pay it a second time | Refused, error 101 | [0f828199](https://stellar.expert/explorer/testnet/tx/0f82819989fb8acd966659613010a2cf6fdfc45c120500b72f3813d104dca52d) |
| Schedule ten with one signature | Success | [173309f1](https://stellar.expert/explorer/testnet/tx/173309f126bddfb07d34da80b80ae78ff06b5e8c6531918120fa34ec1ce24f8c) |
| Cancel one | Success | [b477983c](https://stellar.expert/explorer/testnet/tx/b477983cba6fd00f67fa9714917d993e4ee8b147d6f3d37e511c27b0fded24f4) |
| Pay the cancelled one | Refused, error 101 | [2917c799](https://stellar.expert/explorer/testnet/tx/2917c799591a23a517655e34baf520d36d778b9c9cf45c05a0c8bf15a1fff1b5) |

## Test XLM

| What happened | Result | Transaction |
|---|---|---|
| Schedule one payment | Success | [07ef29fb](https://stellar.expert/explorer/testnet/tx/07ef29fbcae0edfea551f414bafbd722ba2632603a096c59cc00f8ced8cd0a83) |
| Pay it too early | Refused, error 102 | [a734a307](https://stellar.expert/explorer/testnet/tx/a734a30722f0382556250845e9cc0ef3dd7aa7620d859461a406c18da5582319) |
| Pay it on time | Success, payee got exactly 0.10 | [413307a6](https://stellar.expert/explorer/testnet/tx/413307a6a77e186efbbd1f19eb87873b9c328cd307809b9e494b96a48d785eac) |
| Pay it a second time | Refused, error 101 | [437ae65e](https://stellar.expert/explorer/testnet/tx/437ae65e5dea1d1bc06bf5630a34e808eaf2d212265fea8409d50f0317aef8b4) |
| Schedule ten with one signature | Success | [323846b4](https://stellar.expert/explorer/testnet/tx/323846b47968393624778715cc40efe000dbf9b3036999713389c574909f7b33) |
| Cancel one | Success | [04e9a89e](https://stellar.expert/explorer/testnet/tx/04e9a89e2465d1cc218cdc1cec438430271acfb98569524dea796f470c25ea6c) |
| Pay the cancelled one | Refused, error 101 | [c3269d48](https://stellar.expert/explorer/testnet/tx/c3269d48bd06b609c1fc3fb874df9e8f6c16565a414e252962ebc7fb0dfbbf98) |

## Fees

Measured by how much the payer's balance fell, storage for about six months included.

| Call | Fee in test XLM |
|---|---|
| Schedule 1 payment | 0.12 to 0.16 |
| Schedule 10 payments | 1.20 to 1.23 |
| Execute 1 payment | 0.001 |
