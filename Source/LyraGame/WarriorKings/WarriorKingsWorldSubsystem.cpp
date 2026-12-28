// Boots the Warrior-Kings title and the Benin City invasion slice.

#include "WarriorKings/WarriorKingsWorldSubsystem.h"

#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Styling/CoreStyle.h"
#include "TimerManager.h"
#include "Components/PointLightComponent.h"
#include "Engine/PointLight.h"
#include "WarriorKings/WarriorKingsAlly.h"
#include "WarriorKings/WarriorKingsAsoro.h"
#include "WarriorKings/WarriorKingsCity.h"
#include "WarriorKings/WarriorKingsInvader.h"
#include "WarriorKings/WarriorKingsMaskPickup.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsWorldSubsystem)

bool UWarriorKingsWorldSubsystem::DoesSupportWorldType(const EWorldType::Type WorldType) const
{
	return WorldType == EWorldType::Game || WorldType == EWorldType::PIE;
}

void UWarriorKingsWorldSubsystem::OnWorldBeginPlay(UWorld& InWorld)
{
	Super::OnWorldBeginPlay(InWorld);
	if (!InWorld.IsGameWorld())
	{
		return;
	}

	InWorld.GetTimerManager().SetTimer(StartTimer, this, &UWarriorKingsWorldSubsystem::TryBeginSlice, 0.75f, false);
}

void UWarriorKingsWorldSubsystem::Deinitialize()
{
	if (UWorld* World = GetWorld())
	{
		World->GetTimerManager().ClearTimer(StartTimer);
		World->GetTimerManager().ClearTimer(TickTimer);
	}
	RemoveOverlay();
	Super::Deinitialize();
}

void UWarriorKingsWorldSubsystem::TryBeginSlice()
{
	UWorld* World = GetWorld();
	if (World == nullptr || bSliceStarted)
	{
		return;
	}

	if (World->GetFirstPlayerController() == nullptr)
	{
		World->GetTimerManager().SetTimer(StartTimer, this, &UWarriorKingsWorldSubsystem::TryBeginSlice, 0.4f, false);
		return;
	}

	bSliceStarted = true;
	Phase = EWarriorKingsPhase::Title;
	ShowTitle();
	World->GetTimerManager().SetTimer(TickTimer, this, &UWarriorKingsWorldSubsystem::TickSlice, 0.016f, true);
}

void UWarriorKingsWorldSubsystem::StartDefence()
{
	if (Phase != EWarriorKingsPhase::Title && Phase != EWarriorKingsPhase::Briefing && Phase != EWarriorKingsPhase::Victory && Phase != EWarriorKingsPhase::Defeat)
	{
		return;
	}

	if (Phase == EWarriorKingsPhase::Title)
	{
		ShowBriefing();
		return;
	}

	ShowTreaty();
}

void UWarriorKingsWorldSubsystem::RefuseTreaty()
{
	if (Phase != EWarriorKingsPhase::Treaty)
	{
		return;
	}
	BeginWaveOne();
}

void UWarriorKingsWorldSubsystem::NotifyInvaderDefeated(AWarriorKingsInvader* Invader)
{
	if (Invader == nullptr)
	{
		return;
	}

	if ((Phase == EWarriorKingsPhase::WaveOne || Phase == EWarriorKingsPhase::WaveTwo) && CountLivingInvaders() == 0)
	{
		if (Phase == EWarriorKingsPhase::WaveOne)
		{
			BeginBetweenWaves();
		}
		else
		{
			ShowEnding(true);
		}
	}
}

void UWarriorKingsWorldSubsystem::SignalWarriors()
{
	if (Phase != EWarriorKingsPhase::WaveOne && Phase != EWarriorKingsPhase::WaveTwo && Phase != EWarriorKingsPhase::BetweenWaves)
	{
		return;
	}
	if (SignalCooldown > 0.0f || Asoro == nullptr)
	{
		return;
	}

	SignalCooldown = 12.0f;
	SpawnAlliesIfNeeded();
	for (AWarriorKingsAlly* Ally : Allies)
	{
		if (Ally != nullptr)
		{
			Ally->Rally();
		}
	}

	SignalMessage = TEXT("Asoro sounds the war horn. Benin warriors rally to fight beside him.");
	SignalMessageRemaining = 4.0f;
	ShowHornCue();
	LastHudText.Reset();
}

void UWarriorKingsWorldSubsystem::SpawnAlliesIfNeeded()
{
	if (Allies.Num() > 0 || GetWorld() == nullptr || City == nullptr)
	{
		return;
	}

	const FVector Base = City->GetPlayerStart() + FVector(-400.0f, 500.0f, -60.0f);
	for (int32 Index = 0; Index < 4; ++Index)
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		const FVector Location = Base + FVector(static_cast<float>(Index) * 180.0f, 0.0f, 0.0f);
		if (AWarriorKingsAlly* Ally = GetWorld()->SpawnActor<AWarriorKingsAlly>(Location, FRotator(0.0f, -90.0f, 0.0f), Params))
		{
			Ally->BuildArmor();
			if (Index == 1 || Index == 3)
			{
				Ally->SetWeapon(EWarriorKingsWeapon::Rifle);
			}
			else if (Index == 2)
			{
				Ally->SetWeapon(EWarriorKingsWeapon::Bow);
			}
			Allies.Add(Ally);
		}
	}
}

void UWarriorKingsWorldSubsystem::ShowHornCue()
{
	if (GetWorld() == nullptr || Asoro == nullptr)
	{
		return;
	}

	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	if (APointLight* Cue = GetWorld()->SpawnActor<APointLight>(Asoro->GetActorLocation() + FVector(0.0f, 0.0f, 160.0f), FRotator::ZeroRotator, Params))
	{
		if (UPointLightComponent* Light = Cast<UPointLightComponent>(Cue->GetLightComponent()))
		{
			Light->SetMobility(EComponentMobility::Movable);
			Light->SetIntensity(8000.0f);
			Light->SetLightColor(FLinearColor(1.0f, 0.72f, 0.28f));
			Light->SetAttenuationRadius(900.0f);
		}
		Cue->SetLifeSpan(1.4f);
	}
}

void UWarriorKingsWorldSubsystem::NotifyAsoroDefeated()
{
	if (Phase == EWarriorKingsPhase::WaveOne || Phase == EWarriorKingsPhase::WaveTwo || Phase == EWarriorKingsPhase::BetweenWaves)
	{
		ShowEnding(false);
	}
}

bool UWarriorKingsWorldSubsystem::IsEnemyFirePaused() const
{
	return FirePausedRemaining > 0.0f;
}

void UWarriorKingsWorldSubsystem::PauseEnemyFire(float Seconds)
{
	FirePausedRemaining = FMath::Max(FirePausedRemaining, Seconds);
}

void UWarriorKingsWorldSubsystem::ShowTitle()
{
	Phase = EWarriorKingsPhase::Title;
	SetUiInput(true);

	TSharedRef<SWidget> Panel =
		SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SBorder)
			.BorderBackgroundColor(FLinearColor(0.12f, 0.04f, 0.03f, 0.94f))
			.Padding(48.0f)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 40.0f)
				[
					SNew(STextBlock)
					.Text(FText::FromString(TEXT("WARRIOR-KINGS")))
					.Font(FCoreStyle::GetDefaultFontStyle("Bold", 48))
					.ColorAndOpacity(FLinearColor(0.93f, 0.74f, 0.38f))
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 8.0f)
				[
					SNew(STextBlock)
					.Text(FText::FromString(TEXT("The Kingdom of Benin")))
					.Font(FCoreStyle::GetDefaultFontStyle("Regular", 22))
					.ColorAndOpacity(FLinearColor(0.9f, 0.82f, 0.7f))
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 28.0f)
				[
					SNew(STextBlock)
					.AutoWrapText(true)
					.Text(FText::FromString(TEXT("Defend Benin City as Asoro. The kingdom refuses the treaty, and the invasion comes to the gate.")))
					.Font(FCoreStyle::GetDefaultFontStyle("Regular", 16))
					.ColorAndOpacity(FLinearColor::White)
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 24.0f)
				[
					SNew(SButton)
					.OnClicked_Lambda([this]()
					{
						StartDefence();
						return FReply::Handled();
					})
					[
						SNew(STextBlock)
						.Text(FText::FromString(TEXT("Read the briefing")))
						.Font(FCoreStyle::GetDefaultFontStyle("Bold", 16))
					]
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 16.0f)
				[
					SNew(STextBlock)
					.Text(FText::FromString(TEXT("Press Enter to continue. Click the game view first if the button does not respond.")))
					.Font(FCoreStyle::GetDefaultFontStyle("Regular", 13))
					.ColorAndOpacity(FLinearColor(0.8f, 0.75f, 0.68f))
				]
			]
		];

	RemoveOverlay();
	OverlayWidget = Panel;
	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		Viewport->AddViewportWidgetContent(Panel, 2000);
	}
}

void UWarriorKingsWorldSubsystem::ShowBriefing()
{
	Phase = EWarriorKingsPhase::Briefing;
	SetUiInput(true);

	const FString Briefing =
		TEXT("You are Asoro, defender of Benin City.\n\n")
		TEXT("Oba Ovonramwen has refused the British treaty. The refusal is the cause of the invasion.\n")
		TEXT("Ologbosere and the city's warriors stand with the kingdom. This defence is yours to fight.\n\n")
		TEXT("A small first force will come to the south gate. A much stronger second force will follow, with a cannon.\n\n")
		TEXT("Pick up the Warrior Kings mask inside the gate, and the Idia mask at the palace. Either mask strengthens the blade and lets you vanish from gun and cannon fire. Only the Idia mask can pause enemy firing, for 5 seconds.\n\n")
		TEXT("WASD move, hold Left Shift to sprint, double-tap and hold for a faster sprint, mouse look, left mouse strike, E pick up, Q vanish, F Idia pause, H war horn.");

	TSharedRef<SWidget> Panel =
		SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SBorder)
			.BorderBackgroundColor(FLinearColor(0.1f, 0.04f, 0.03f, 0.94f))
			.Padding(40.0f)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(STextBlock)
					.Text(FText::FromString(TEXT("Briefing: the refused treaty")))
					.Font(FCoreStyle::GetDefaultFontStyle("Bold", 28))
					.ColorAndOpacity(FLinearColor(0.93f, 0.74f, 0.38f))
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 18.0f)
				[
					SNew(STextBlock)
					.AutoWrapText(true)
					.Text(FText::FromString(Briefing))
					.Font(FCoreStyle::GetDefaultFontStyle("Regular", 16))
					.ColorAndOpacity(FLinearColor::White)
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 20.0f)
				[
					SNew(SButton)
					.OnClicked_Lambda([this]()
					{
						StartDefence();
						return FReply::Handled();
					})
					[
						SNew(STextBlock)
						.Text(FText::FromString(TEXT("Stand at the gate")))
						.Font(FCoreStyle::GetDefaultFontStyle("Bold", 16))
					]
				]
			]
		];

	RemoveOverlay();
	OverlayWidget = Panel;
	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		Viewport->AddViewportWidgetContent(Panel, 2000);
	}
}

void UWarriorKingsWorldSubsystem::ShowTreaty()
{
	Phase = EWarriorKingsPhase::Treaty;
	HideHostWorld();

	if (City == nullptr)
	{
		City = NewObject<UWarriorKingsCity>(this);
		City->Build(GetWorld(), CityOrigin);
	}

	if (Asoro == nullptr)
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		Asoro = GetWorld()->SpawnActor<AWarriorKingsAsoro>(City->GetPlayerStart(), FRotator(0.0f, -90.0f, 0.0f), Params);
	}

	if (APlayerController* PC = GetWorld()->GetFirstPlayerController())
	{
		if (Asoro != nullptr)
		{
			if (APawn* OldPawn = PC->GetPawn())
			{
				if (OldPawn != Asoro)
				{
					OldPawn->SetActorHiddenInGame(true);
				}
			}
			PC->Possess(Asoro);
			PC->SetViewTarget(Asoro);
			Asoro->SetCombatEnabled(false);
			Asoro->SetCeremonialBladeVisible(true);
		}
	}

	if (!bMasksSpawned && City != nullptr)
	{
		SpawnMask(EWarriorKingsMask::WarriorKings, City->GetWarriorMaskLocation());
		SpawnMask(EWarriorKingsMask::Idia, City->GetIdiaMaskLocation());
		bMasksSpawned = true;
	}

	SetUiInput(true);

	TSharedRef<SWidget> Panel =
		SNew(SOverlay)
		+ SOverlay::Slot()
		.VAlign(VAlign_Bottom)
		[
			SNew(SBorder)
			.BorderBackgroundColor(FLinearColor(0.08f, 0.03f, 0.02f, 0.88f))
			.Padding(28.0f)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(STextBlock)
					.Text(FText::FromString(TEXT("The treaty is refused")))
					.Font(FCoreStyle::GetDefaultFontStyle("Bold", 24))
					.ColorAndOpacity(FLinearColor(0.93f, 0.74f, 0.38f))
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 10.0f)
				[
					SNew(STextBlock)
					.AutoWrapText(true)
					.Text(FText::FromString(TEXT("A British party asks Benin to accept the treaty. Oba Ovonramwen refuses. The refusal prompts the invasion. Asoro carries the ceremonial eben for this moment. Soldiers are already coming up to the south gate.")))
					.Font(FCoreStyle::GetDefaultFontStyle("Regular", 16))
					.ColorAndOpacity(FLinearColor::White)
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 14.0f)
				[
					SNew(SButton)
					.OnClicked_Lambda([this]()
					{
						RefuseTreaty();
						return FReply::Handled();
					})
					[
						SNew(STextBlock)
						.Text(FText::FromString(TEXT("Hold the gate")))
						.Font(FCoreStyle::GetDefaultFontStyle("Bold", 16))
					]
				]
			]
		];

	RemoveOverlay();
	OverlayWidget = Panel;
	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		Viewport->AddViewportWidgetContent(Panel, 2000);
	}
}

void UWarriorKingsWorldSubsystem::BeginWaveOne()
{
	Phase = EWarriorKingsPhase::WaveOne;
	PhaseTime = 0.0f;
	LastHudText.Reset();
	if (Asoro != nullptr)
	{
		Asoro->SetCombatEnabled(true);
		Asoro->SetCeremonialBladeVisible(false);
	}
	SetUiInput(false);
	SpawnWave(1);
	RefreshHud();
}

void UWarriorKingsWorldSubsystem::BeginBetweenWaves()
{
	Phase = EWarriorKingsPhase::BetweenWaves;
	PhaseTime = 0.0f;
	RefreshHud();
}

void UWarriorKingsWorldSubsystem::BeginWaveTwo()
{
	Phase = EWarriorKingsPhase::WaveTwo;
	PhaseTime = 0.0f;
	SpawnWave(2);
	RefreshHud();
}

void UWarriorKingsWorldSubsystem::ShowEnding(bool bWon)
{
	Phase = bWon ? EWarriorKingsPhase::Victory : EWarriorKingsPhase::Defeat;
	if (Asoro != nullptr)
	{
		Asoro->SetCombatEnabled(false);
	}
	SetUiInput(true);

	const FString Title = bWon ? TEXT("The gate holds") : TEXT("Asoro has fallen");
	const FString Body = bWon
		? TEXT("The first wave was driven back, and the stronger second wave was held at the gate. Later chapters will tell the rest of the invasion, the palace, and the Bronzes.")
		: TEXT("The invaders broke through this defence. Press R, or choose to stand again, and return to the gate.");

	TSharedRef<SWidget> Panel =
		SNew(SOverlay)
		+ SOverlay::Slot()
		[
			SNew(SBorder)
			.BorderBackgroundColor(FLinearColor(0.1f, 0.04f, 0.03f, 0.92f))
			.Padding(40.0f)
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight()
				[
					SNew(STextBlock)
					.Text(FText::FromString(Title))
					.Font(FCoreStyle::GetDefaultFontStyle("Bold", 32))
					.ColorAndOpacity(FLinearColor(0.93f, 0.74f, 0.38f))
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 16.0f)
				[
					SNew(STextBlock)
					.AutoWrapText(true)
					.Text(FText::FromString(Body))
					.Font(FCoreStyle::GetDefaultFontStyle("Regular", 16))
					.ColorAndOpacity(FLinearColor::White)
				]
				+ SVerticalBox::Slot().AutoHeight().Padding(0.0f, 18.0f)
				[
					SNew(SButton)
					.OnClicked_Lambda([this]()
					{
						if (UWorld* World = GetWorld())
						{
							UGameplayStatics::OpenLevel(World, FName(*UGameplayStatics::GetCurrentLevelName(World)));
						}
						return FReply::Handled();
					})
					[
						SNew(STextBlock)
						.Text(FText::FromString(TEXT("Stand again")))
						.Font(FCoreStyle::GetDefaultFontStyle("Bold", 16))
					]
				]
			]
		];

	RemoveOverlay();
	OverlayWidget = Panel;
	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		Viewport->AddViewportWidgetContent(Panel, 2000);
	}
}

void UWarriorKingsWorldSubsystem::TickSlice()
{
	UWorld* World = GetWorld();
	if (World == nullptr)
	{
		return;
	}

	const float Delta = 0.016f;
	PhaseTime += Delta;
	FirePausedRemaining = FMath::Max(0.0f, FirePausedRemaining - Delta);
	SignalCooldown = FMath::Max(0.0f, SignalCooldown - Delta);
	SignalMessageRemaining = FMath::Max(0.0f, SignalMessageRemaining - Delta);

	APlayerController* PC = World->GetFirstPlayerController();
	const bool bSignalDown = PC != nullptr && PC->IsInputKeyDown(EKeys::H);
	if (bSignalDown && !bSignalWasDown)
	{
		SignalWarriors();
	}
	bSignalWasDown = bSignalDown;
	const bool bEnterDown = PC != nullptr && PC->IsInputKeyDown(EKeys::Enter);
	if (bEnterDown && !bEnterWasDown)
	{
		if (Phase == EWarriorKingsPhase::Title || Phase == EWarriorKingsPhase::Briefing)
		{
			StartDefence();
		}
		else if (Phase == EWarriorKingsPhase::Treaty)
		{
			RefuseTreaty();
		}
	}
	bEnterWasDown = bEnterDown;

	const bool bRestartDown = PC != nullptr && PC->IsInputKeyDown(EKeys::R);
	if (bRestartDown && !bRestartWasDown)
	{
		if (Phase == EWarriorKingsPhase::Victory || Phase == EWarriorKingsPhase::Defeat)
		{
			UGameplayStatics::OpenLevel(World, FName(*UGameplayStatics::GetCurrentLevelName(World)));
		}
	}
	bRestartWasDown = bRestartDown;

	if (Phase == EWarriorKingsPhase::BetweenWaves && PhaseTime >= 4.0f)
	{
		BeginWaveTwo();
	}

	if (Phase == EWarriorKingsPhase::WaveOne || Phase == EWarriorKingsPhase::WaveTwo || Phase == EWarriorKingsPhase::BetweenWaves)
	{
		RefreshHud();
	}

	if (City != nullptr && Asoro != nullptr)
	{
		const bool bShowMood = Asoro->IsVanished() || IsEnemyFirePaused();
		City->UpdateMaskMood(Asoro->GetActorLocation(), bShowMood, Asoro->HasIdiaMask() && IsEnemyFirePaused());
	}
}

void UWarriorKingsWorldSubsystem::RefreshHud()
{
	FString Text = BuildHudText();
	if (Text == LastHudText && OverlayWidget.IsValid())
	{
		return;
	}
	LastHudText = Text;
	TSharedRef<SWidget> Panel =
		SNew(SOverlay)
		+ SOverlay::Slot()
		.HAlign(HAlign_Left)
		.VAlign(VAlign_Top)
		.Padding(24.0f)
		[
			SNew(SBorder)
			.BorderBackgroundColor(FLinearColor(0.05f, 0.02f, 0.02f, 0.7f))
			.Padding(14.0f)
			[
				SNew(STextBlock)
				.Text(FText::FromString(Text))
				.Font(FCoreStyle::GetDefaultFontStyle("Regular", 15))
				.ColorAndOpacity(FLinearColor::White)
			]
		];

	RemoveOverlay();
	OverlayWidget = Panel;
	if (UWorld* World = GetWorld())
	{
		if (UGameViewportClient* Viewport = World->GetGameViewport())
		{
			Viewport->AddViewportWidgetContent(Panel, 1500);
		}
	}
}

void UWarriorKingsWorldSubsystem::RemoveOverlay()
{
	if (OverlayWidget.IsValid())
	{
		if (UWorld* World = GetWorld())
		{
			if (UGameViewportClient* Viewport = World->GetGameViewport())
			{
				Viewport->RemoveViewportWidgetContent(OverlayWidget.ToSharedRef());
			}
		}
		OverlayWidget.Reset();
	}
}

void UWarriorKingsWorldSubsystem::SetUiInput(bool bUi)
{
	APlayerController* PC = GetWorld() ? GetWorld()->GetFirstPlayerController() : nullptr;
	if (PC == nullptr)
	{
		return;
	}

	PC->SetShowMouseCursor(bUi);
	if (bUi)
	{
		FInputModeGameAndUI Mode;
		Mode.SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock);
		Mode.SetHideCursorDuringCapture(false);
		PC->SetInputMode(Mode);
	}
	else
	{
		FInputModeGameOnly Mode;
		PC->SetInputMode(Mode);
	}
}

void UWarriorKingsWorldSubsystem::SpawnMask(EWarriorKingsMask MaskKind, const FVector& Location)
{
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	if (AWarriorKingsMaskPickup* Pickup = GetWorld()->SpawnActor<AWarriorKingsMaskPickup>(Location, FRotator::ZeroRotator, Params))
	{
		Pickup->Configure(MaskKind);
		Masks.Add(Pickup);
	}
}

void UWarriorKingsWorldSubsystem::SpawnWave(int32 Wave)
{
	if (City == nullptr || Asoro == nullptr)
	{
		return;
	}

	const int32 Count = (Wave <= 1) ? 4 : 9;
	for (int32 Index = 0; Index < Count; ++Index)
	{
		const FVector Location = (Wave <= 1) ? City->GetWaveOneSpawn(Index) : City->GetWaveTwoSpawn(Index);
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		if (AWarriorKingsInvader* Invader = GetWorld()->SpawnActor<AWarriorKingsInvader>(Location, FRotator(0.0f, 90.0f, 0.0f), Params))
		{
			Invader->Configure(Asoro, Wave, false);
			Invaders.Add(Invader);
		}
	}

	if (Wave >= 2)
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		if (AWarriorKingsInvader* Cannon = GetWorld()->SpawnActor<AWarriorKingsInvader>(City->GetCannonSpawn(), FRotator(0.0f, 90.0f, 0.0f), Params))
		{
			Cannon->Configure(Asoro, Wave, true);
			Invaders.Add(Cannon);
		}
	}
}

int32 UWarriorKingsWorldSubsystem::CountLivingInvaders() const
{
	int32 Living = 0;
	for (const AWarriorKingsInvader* Invader : Invaders)
	{
		if (Invader != nullptr && !Invader->IsDefeated())
		{
			++Living;
		}
	}
	return Living;
}

void UWarriorKingsWorldSubsystem::HideHostWorld()
{
	UWorld* World = GetWorld();
	if (World == nullptr)
	{
		return;
	}

	for (TActorIterator<APawn> It(World); It; ++It)
	{
		if (*It != Asoro)
		{
			It->SetActorHiddenInGame(true);
		}
	}
}

FString UWarriorKingsWorldSubsystem::BuildHudText() const
{
	FString PhaseName = TEXT("Benin City");
	switch (Phase)
	{
	case EWarriorKingsPhase::Treaty: PhaseName = TEXT("Treaty refused"); break;
	case EWarriorKingsPhase::WaveOne: PhaseName = TEXT("First wave"); break;
	case EWarriorKingsPhase::BetweenWaves: PhaseName = TEXT("The first wave is broken"); break;
	case EWarriorKingsPhase::WaveTwo: PhaseName = TEXT("Second wave"); break;
	default: break;
	}

	FString Text = PhaseName;
	if (Asoro != nullptr)
	{
		Text += TEXT("\n") + Asoro->GetStatusLine();
	}
	Text += FString::Printf(TEXT("\nInvaders still standing: %d"), CountLivingInvaders());
	if (FirePausedRemaining > 0.0f)
	{
		Text += FString::Printf(TEXT("\nIdia mask: enemy fire paused (%.1fs)"), FirePausedRemaining);
	}
	if (!GetSignalMessage().IsEmpty())
	{
		Text += TEXT("\n") + GetSignalMessage();
	}
	if (SignalCooldown > 0.0f)
	{
		Text += FString::Printf(TEXT("\nWar horn ready in %.0fs"), SignalCooldown);
	}
	Text += TEXT("\nShift sprint   E mask   Q vanish   F Idia pause   H war horn   Left mouse blade");
	if (Phase == EWarriorKingsPhase::BetweenWaves)
	{
		Text += TEXT("\nThe stronger second wave is coming. The Idia mask is at the palace.");
	}
	return Text;
}
