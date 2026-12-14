// Lowercase entries from the macOS web2 list that would otherwise trigger
// a mechanical edit (see NOTICE.txt). These are never correction targets.
export const exceptions = new Set(`
abord abortin abusee acred adance adust adventuress advertisee advisee
advocatess adyton aegle agena agiel agnel agnus ahunt algebar algin alkes allice
alterate alterative altin alumium ambeer ameen amnia annul anser antal anther
appliable araba arcing arean arided arist arrent arrie assaut babby bagre balli
banns barabra bardy bargee barrer bastaard batan battel baure beest beeth
beeware bibble biding billon boder boerdom bonce boody boother boree borer braca
brail braker brazilin brede bribee brith bruke bulling bulter burry cabble
caloris canel caner cantoon caret carful caries carlina carline carls caroon
carse casal cassino casula causally celerity cental centry cerate cerated
ceration cered cetic challengee chanst chare charer chargee charr chasse cheke
chinee chinse choes choop circe citee citess cobbra cocco codding coling colla
collet colombina columba commandeer communicatee complin compter conducing coner
conine constat contactor conter coomb coony coost copis coppy coree corer
cotemporary couped courge couter crepy cretification cretion crooner crusie
cultch cultual curst daimen dalle damine damme darst decare decease dedicatee
defat deice deign delegatee delver demark diaster dimeter dischargee distributee
divorcee divvers doated doest donatee donee droop dully dynamis eagless eagre
earing eastre educatee eduction elabrate elean elver enage endorsee englad
ensuer enure equiped escapee essene examinee excusive excuss experient expiree
farer farse fibber filer fining finned finner firring flexile floey floria flota
fluor fooster forgie forset fouth framer frist fronter froom froward fusee galee
galla galloon gammer garce gardeen gater gazee generall genty gilse gonne
gradate gradation grandam grandee grane graphis grater grece guily hamsa
handless hassel hatted hatting hazle heald heathy hellen heroess hirse historial
hocky holer holing hooly hooped hooping hoose hosed hostie ierne illess imperil
impot incudes indan indiction inger insection intermediae interset intestate
introducee inured invitable invitee japanee jennier jewely krama laang lader
lading laking lated lation laugher leally lecturee lecturess legendry lenard
lenth lessn libral limma linos livre loess loggin lutra madid maffia maiid maire
managee manal mandatee maness mange manilla manis manufacturess manul marid
mathes matin matta matting mediacid meeter melas merist micelle miler miliary
minium minning minuet moble molle moorn moost mooth mortgagee moter musci
napless nassa navvy neele neter nevoy nickle nicknamee nigre niter nobble noter
noway ohmage operae operatee orach orage orchester orgue orignal outre paining
pallette palster pament panful pannel parer parial paries paring parly parol
parolee parsi parter passo patly patrial patroon perit personalty pervious
perviously petre petter phill phillis piked piking pilled pipper piratess platic
platted pledgee pleny plyer polos poral porer potto prase precent preception
prefectly preform preformed prehaps premiss prest principes prine prion promisee
propper prosect prosection pross provine provokee pryer puling pulish purre
quaters queery queest quickset quotee raash ragging ramed raper rappe rappist
rater reaal readd reagin recognizee reconcilee rection redue reenge refect
refection reget reginal regreet relace releasee relection remainer reman repace
repot resect resee reservee residental resing resole retan retial retie retier
retin revisee riddel ridder riffle riving robbin romane romanic roosa rosated
roter roughy ruing ruller runed runer sahme saiid salay salse salvagee samel
sapin saple sarra satined savation scalled scarp scarry scatch scorse scrae
scram scrath scray screed secre seeingly segreant semeed sensile serail seral
serean serer serous setal shaps shavee sheld sherif shied shier shinning shinny
shoop shorer shott shrap silene silyl simling simmon simoon simson sinal singe
siver slatted slatter slaty slavey slighty snapps snipper sobber solan soldi
sollar soree sotol sovite spann sparred spary spier spirt spise spoot sprad
sprig staab staling stane stanly staree starer stary stater steerling steeve
stela stele stema stere stetch stirp stirps stoach stollen stong stoory stoping
storge strae stram strati strave strenth stret strig stright strit stroy suable
suist swayer sweer swith tabes tabet tackless tacso taled talis talles tarin
taruma tates tecnology teest tempre tenson teras theat theer thereas thone throe
tiddy tigre timeliine tinny tittle toady togue toher tooken trama transforation
treasuress treey trias tripel tripple trumph tunna tweest typees ulnar unbale
underling unfar unform unlie unsued untie urent urled urling vaccinee vinage
visile vison vitta volage vouge waesome wagger waker waled waling warth
whatsoeer wheen wheer wheneer whereer whist whits widder wisse witess woning
wresting wried wrier writee writter wroth
wrothy
`.trim().split(/\s+/));
