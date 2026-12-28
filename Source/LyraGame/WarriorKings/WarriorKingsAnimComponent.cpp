// Plays the baked warrior animation with runtime skinning.

#include "WarriorKings/WarriorKingsAnimComponent.h"

#include "Components/SceneComponent.h"
#include "Engine/Texture2D.h"
#include "GameFramework/Actor.h"
#include "ImageUtils.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "ProceduralMeshComponent.h"

#include UE_INLINE_GENERATED_CPP_BY_NAME(WarriorKingsAnimComponent)

namespace WarriorAnim
{
	struct FVertex
	{
		FVector Position;
		FVector Normal;
		FVector2D UV;
		uint8 Bones[4];
		float Weights[4];
	};

	struct FMesh
	{
		TArray<FVertex> Vertices;
		TArray<int32> Triangles;
	};

	struct FClip
	{
		FString Name;
		float Fps = 24.0f;
		int32 FrameCount = 0;
		bool bLoop = true;
		// FrameCount * BoneCount matrices, then one head position per frame.
		TArray<float> Matrices;
		TArray<FVector> Heads;
		TArray<FVector> Muzzles;
		TArray<FVector> Arrows;
	};

	struct FAsset
	{
		int32 BoneCount = 0;
		TArray<FMesh> Meshes;
		TArray<FClip> Clips;
		bool bLoaded = false;
		bool bTried = false;
	};

	static FAsset GAsset;
	static TWeakObjectPtr<UTexture2D> GBodyTexture;
	static TWeakObjectPtr<UTexture2D> GAdaTexture;
	static TWeakObjectPtr<UTexture2D> GEbenTexture;
	static TWeakObjectPtr<UTexture2D> GRifleTexture;
	static TWeakObjectPtr<UTexture2D> GBowTexture;
	static TWeakObjectPtr<UTexture2D> GArrowTexture;

	static FString FindRuntimeFile(const TCHAR* FileName)
	{
		const FString Relative = FString(TEXT("WarriorKings/Runtime")) / FileName;
		const TArray<FString> Roots = {
			FPaths::ProjectContentDir(),
			FPaths::ProjectDir() / TEXT("Content"),
			FPaths::LaunchDir() / TEXT("Lyra/Content"),
			FPaths::LaunchDir() / TEXT("Content")
		};
		for (const FString& Root : Roots)
		{
			const FString Candidate = Root / Relative;
			if (FPaths::FileExists(Candidate))
			{
				return Candidate;
			}
		}
		return FString();
	}

	static bool ReadBytes(const TArray<uint8>& Data, int32& Offset, void* Dest, int32 Count)
	{
		if (Offset < 0 || Count < 0 || Offset + Count > Data.Num())
		{
			return false;
		}
		FMemory::Memcpy(Dest, Data.GetData() + Offset, Count);
		Offset += Count;
		return true;
	}

	static bool ReadString(const TArray<uint8>& Data, int32& Offset, FString& Out)
	{
		uint16 Length = 0;
		if (!ReadBytes(Data, Offset, &Length, sizeof(Length)))
		{
			return false;
		}
		if (Offset + Length > Data.Num())
		{
			return false;
		}
		TArray<ANSICHAR> Chars;
		Chars.Append(reinterpret_cast<const ANSICHAR*>(Data.GetData() + Offset), Length);
		Chars.Add('\0');
		Offset += Length;
		Out = ANSI_TO_TCHAR(Chars.GetData());
		return true;
	}

	static bool LoadAsset()
	{
		if (GAsset.bTried)
		{
			return GAsset.bLoaded;
		}
		GAsset.bTried = true;

		const FString Path = FindRuntimeFile(TEXT("Warrior.anim"));
		TArray<uint8> Data;
		if (Path.IsEmpty() || !FFileHelper::LoadFileToArray(Data, *Path) || Data.Num() < 8)
		{
			return false;
		}

		int32 Offset = 0;
		ANSICHAR Magic[8];
		if (!ReadBytes(Data, Offset, Magic, 8) || FMemory::Memcmp(Magic, "WKANIM1", 7) != 0)
		{
			return false;
		}

		uint32 BoneCount = 0;
		if (!ReadBytes(Data, Offset, &BoneCount, sizeof(BoneCount)) || BoneCount == 0 || BoneCount > 128)
		{
			return false;
		}
		GAsset.BoneCount = static_cast<int32>(BoneCount);
		for (uint32 BoneIndex = 0; BoneIndex < BoneCount; ++BoneIndex)
		{
			int32 Parent = -1;
			FString Name;
			if (!ReadBytes(Data, Offset, &Parent, sizeof(Parent)) || !ReadString(Data, Offset, Name))
			{
				return false;
			}
		}

		uint32 MeshCount = 0;
		if (!ReadBytes(Data, Offset, &MeshCount, sizeof(MeshCount)) || MeshCount == 0 || MeshCount > 8)
		{
			return false;
		}
		for (uint32 MeshIndex = 0; MeshIndex < MeshCount; ++MeshIndex)
		{
			uint32 VertexCount = 0;
			uint32 IndexCount = 0;
			if (!ReadBytes(Data, Offset, &VertexCount, sizeof(VertexCount)) || !ReadBytes(Data, Offset, &IndexCount, sizeof(IndexCount)))
			{
				return false;
			}
			FMesh Mesh;
			Mesh.Vertices.SetNum(static_cast<int32>(VertexCount));
			for (uint32 VertexIndex = 0; VertexIndex < VertexCount; ++VertexIndex)
			{
				FVertex& Vertex = Mesh.Vertices[VertexIndex];
				float Values[8];
				if (!ReadBytes(Data, Offset, Values, sizeof(Values))
					|| !ReadBytes(Data, Offset, Vertex.Bones, 4)
					|| !ReadBytes(Data, Offset, Vertex.Weights, sizeof(Vertex.Weights)))
				{
					return false;
				}
				Vertex.Position = FVector(Values[0], Values[1], Values[2]);
				Vertex.Normal = FVector(Values[3], Values[4], Values[5]);
				Vertex.UV = FVector2D(Values[6], Values[7]);
			}
			Mesh.Triangles.SetNum(static_cast<int32>(IndexCount));
			if (!ReadBytes(Data, Offset, Mesh.Triangles.GetData(), static_cast<int32>(IndexCount * sizeof(int32))))
			{
				return false;
			}
			GAsset.Meshes.Add(MoveTemp(Mesh));
		}

		uint32 ClipCount = 0;
		if (!ReadBytes(Data, Offset, &ClipCount, sizeof(ClipCount)))
		{
			return false;
		}
		for (uint32 ClipIndex = 0; ClipIndex < ClipCount; ++ClipIndex)
		{
			FClip Clip;
			uint8 Loop = 0;
			uint32 FrameCount = 0;
			if (!ReadBytes(Data, Offset, &Clip.Fps, sizeof(Clip.Fps))
				|| !ReadBytes(Data, Offset, &FrameCount, sizeof(FrameCount))
				|| !ReadBytes(Data, Offset, &Loop, sizeof(Loop))
				|| !ReadString(Data, Offset, Clip.Name))
			{
				return false;
			}
			Clip.FrameCount = static_cast<int32>(FrameCount);
			Clip.bLoop = Loop != 0;
			const int32 MatrixFloats = Clip.FrameCount * GAsset.BoneCount * 16;
			Clip.Matrices.SetNum(MatrixFloats);
			Clip.Heads.SetNum(Clip.FrameCount);
			Clip.Muzzles.SetNum(Clip.FrameCount);
			Clip.Arrows.SetNum(Clip.FrameCount);
			for (int32 Frame = 0; Frame < Clip.FrameCount; ++Frame)
			{
				float* Dest = Clip.Matrices.GetData() + Frame * GAsset.BoneCount * 16;
				if (!ReadBytes(Data, Offset, Dest, GAsset.BoneCount * 16 * sizeof(float)))
				{
					return false;
				}
				float Head[3];
				float Muzzle[3];
				float Arrow[3];
				if (!ReadBytes(Data, Offset, Head, sizeof(Head))
					|| !ReadBytes(Data, Offset, Muzzle, sizeof(Muzzle))
					|| !ReadBytes(Data, Offset, Arrow, sizeof(Arrow)))
				{
					return false;
				}
				Clip.Heads[Frame] = FVector(Head[0], Head[1], Head[2]);
				Clip.Muzzles[Frame] = FVector(Muzzle[0], Muzzle[1], Muzzle[2]);
				Clip.Arrows[Frame] = FVector(Arrow[0], Arrow[1], Arrow[2]);
			}
			GAsset.Clips.Add(MoveTemp(Clip));
		}

		GAsset.bLoaded = GAsset.Meshes.Num() >= 2 && GAsset.Clips.Num() > 0;
		return GAsset.bLoaded;
	}

	static UTexture2D* LoadTexture(const TCHAR* FileName, TWeakObjectPtr<UTexture2D>& Cache)
	{
		if (Cache.IsValid())
		{
			return Cache.Get();
		}
		const FString Path = FindRuntimeFile(FileName);
		if (Path.IsEmpty())
		{
			return nullptr;
		}
		UTexture2D* Texture = FImageUtils::ImportFileAsTexture2D(Path);
		if (Texture != nullptr)
		{
			Texture->SRGB = true;
			Texture->UpdateResource();
			Texture->AddToRoot();
			Cache = Texture;
		}
		return Texture;
	}

	static void ApplyMaterial(UProceduralMeshComponent* Mesh, UObject* Owner, UTexture2D* Texture)
	{
		UMaterialInterface* WeaponMaterial = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Weapons/Generic/Materials/M_Weapon.M_Weapon"));
		if (Texture != nullptr && WeaponMaterial != nullptr)
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(WeaponMaterial, Owner))
			{
				Mid->SetTextureParameterValue(TEXT("Albedo"), Texture);
				Mid->SetTextureParameterValue(TEXT("BaseColor"), Texture);
				Mesh->SetMaterial(0, Mid);
				return;
			}
		}
		if (UMaterialInterface* Fallback = LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial")))
		{
			if (UMaterialInstanceDynamic* Mid = UMaterialInstanceDynamic::Create(Fallback, Owner))
			{
				Mid->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.28f, 0.18f, 0.12f));
				Mesh->SetMaterial(0, Mid);
			}
		}
	}

	struct FGait
	{
		const TCHAR* Name;
		// Used up to this speed, in cm/s.
		float MaxSpeed;
		// Speed at which the feet of this clip stay put on the ground at normal playback. Measured from the baked clips.
		float GroundSpeed;
	};

	static const FGait Gaits[] = {
		{ TEXT("Walk"), 200.0f, 98.0f },
		{ TEXT("Run"), 590.0f, 452.0f },
		{ TEXT("Sprint"), TNumericLimits<float>::Max(), 626.0f }
	};

	constexpr float IdleSpeed = 20.0f;
	constexpr float MinPlayRate = 0.6f;
	constexpr float MaxPlayRate = 1.6f;
	constexpr float StrideFade = 0.18f;
	constexpr float IdleFade = 0.15f;
	constexpr float AttackFade = 0.08f;

	static const FGait& GaitFor(float Speed)
	{
		for (const FGait& Gait : Gaits)
		{
			if (Speed <= Gait.MaxSpeed)
			{
				return Gait;
			}
		}
		return Gaits[UE_ARRAY_COUNT(Gaits) - 1];
	}

	static int32 FindClip(const FString& Name)
	{
		return GAsset.Clips.IndexOfByPredicate([&Name](const FClip& Clip) { return Clip.Name == Name; });
	}

	/** Looping clips repeat their first frame at the end. Playing that frame too would freeze the legs once per stride. */
	static float ClipDuration(const FClip& Clip)
	{
		const int32 Frames = Clip.bLoop ? Clip.FrameCount - 1 : Clip.FrameCount;
		return static_cast<float>(FMath::Max(Frames, 1)) / FMath::Max(Clip.Fps, 1.0f);
	}
}

UWarriorKingsAnimComponent::UWarriorKingsAnimComponent()
{
	PrimaryComponentTick.bCanEverTick = true;
}

bool UWarriorKingsAnimComponent::LoadWarrior(USceneComponent* Parent, const FVector& RelativeLocation)
{
	if (Parent == nullptr || GetOwner() == nullptr || !WarriorAnim::LoadAsset())
	{
		return false;
	}

	MeshParent = Parent;
	MeshRelativeLocation = RelativeLocation;
	BodyMesh = CreatePart(Parent, RelativeLocation);
	SwordMesh = CreatePart(Parent, RelativeLocation);
	if (WarriorAnim::GAsset.Meshes.Num() >= 5)
	{
		RifleMesh = CreatePart(Parent, RelativeLocation);
		BowMesh = CreatePart(Parent, RelativeLocation);
		ArrowMesh = CreatePart(Parent, RelativeLocation);
	}
	if (WarriorAnim::GAsset.Meshes.Num() >= 6)
	{
		EbenMesh = CreatePart(Parent, RelativeLocation);
	}
	else if (WarriorAnim::GAsset.Meshes.Num() >= 3)
	{
		EbenMesh = CreatePart(Parent, RelativeLocation);
	}

	bLoaded = true;
	ChooseClip();
	ApplyPose();
	if (BodyMesh == nullptr || BodyMesh->GetNumSections() == 0 || SwordMesh == nullptr || SwordMesh->GetNumSections() == 0)
	{
		bLoaded = false;
		BodyMesh->DestroyComponent();
		SwordMesh->DestroyComponent();
		if (RifleMesh) { RifleMesh->DestroyComponent(); }
		if (BowMesh) { BowMesh->DestroyComponent(); }
		if (ArrowMesh) { ArrowMesh->DestroyComponent(); }
		if (EbenMesh) { EbenMesh->DestroyComponent(); }
		BodyMesh = nullptr;
		SwordMesh = nullptr;
		RifleMesh = nullptr;
		BowMesh = nullptr;
		ArrowMesh = nullptr;
		EbenMesh = nullptr;
		return false;
	}
	UTexture2D* AdaTexture = WarriorAnim::LoadTexture(TEXT("WarriorAda.png"), WarriorAnim::GAdaTexture);
	if (AdaTexture == nullptr)
	{
		AdaTexture = WarriorAnim::LoadTexture(TEXT("WarriorSword.png"), WarriorAnim::GAdaTexture);
	}
	WarriorAnim::ApplyMaterial(BodyMesh, GetOwner(), WarriorAnim::LoadTexture(TEXT("WarriorBody.png"), WarriorAnim::GBodyTexture));
	WarriorAnim::ApplyMaterial(SwordMesh, GetOwner(), AdaTexture);
	if (RifleMesh != nullptr)
	{
		WarriorAnim::ApplyMaterial(RifleMesh, GetOwner(), WarriorAnim::LoadTexture(TEXT("WarriorRifle.png"), WarriorAnim::GRifleTexture));
	}
	if (BowMesh != nullptr)
	{
		WarriorAnim::ApplyMaterial(BowMesh, GetOwner(), WarriorAnim::LoadTexture(TEXT("WarriorBow.png"), WarriorAnim::GBowTexture));
	}
	if (ArrowMesh != nullptr)
	{
		WarriorAnim::ApplyMaterial(ArrowMesh, GetOwner(), WarriorAnim::LoadTexture(TEXT("WarriorArrow.png"), WarriorAnim::GArrowTexture));
	}
	if (EbenMesh != nullptr)
	{
		WarriorAnim::ApplyMaterial(EbenMesh, GetOwner(), WarriorAnim::LoadTexture(TEXT("Eben.png"), WarriorAnim::GEbenTexture));
	}
	RefreshBladeVisibility();
	return true;
}

void UWarriorKingsAnimComponent::SetLocomotion(float InSpeed)
{
	Speed = InSpeed;
}

void UWarriorKingsAnimComponent::SetEquippedWeapon(EWarriorKingsWeapon Weapon)
{
	EquippedWeapon = Weapon;
	ChooseClip();
	RefreshBladeVisibility();
}

void UWarriorKingsAnimComponent::PlayAttack()
{
	bAttacking = true;
	bRifleShotArmed = EquippedWeapon == EWarriorKingsWeapon::Rifle;
	bBowReleaseArmed = EquippedWeapon == EWarriorKingsWeapon::Bow;
	const TCHAR* Name = TEXT("Sword_Attack");
	if (EquippedWeapon == EWarriorKingsWeapon::Rifle)
	{
		Name = TEXT("Rifle_Fire");
	}
	else if (EquippedWeapon == EWarriorKingsWeapon::Bow)
	{
		Name = TEXT("Bow_Shoot");
	}
	StartClip(WarriorAnim::FindClip(Name), false, WarriorAnim::AttackFade);
}

bool UWarriorKingsAnimComponent::ConsumeRifleShot()
{
	const bool bShot = bRifleShotPending;
	bRifleShotPending = false;
	return bShot;
}

bool UWarriorKingsAnimComponent::ConsumeBowRelease()
{
	const bool bRelease = bBowReleasePending;
	bBowReleasePending = false;
	return bRelease;
}

FVector UWarriorKingsAnimComponent::GetMuzzleWorldLocation() const
{
	if (MeshParent != nullptr)
	{
		return MeshParent->GetComponentTransform().TransformPosition(MeshRelativeLocation + MuzzleRelativeLocation);
	}
	return MuzzleRelativeLocation;
}

FVector UWarriorKingsAnimComponent::GetArrowWorldLocation() const
{
	if (MeshParent != nullptr)
	{
		return MeshParent->GetComponentTransform().TransformPosition(MeshRelativeLocation + ArrowRelativeLocation);
	}
	return ArrowRelativeLocation;
}

UProceduralMeshComponent* UWarriorKingsAnimComponent::CreatePart(USceneComponent* Parent, const FVector& RelativeLocation)
{
	UProceduralMeshComponent* Mesh = NewObject<UProceduralMeshComponent>(GetOwner());
	Mesh->SetupAttachment(Parent);
	Mesh->SetRelativeLocation(RelativeLocation);
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->RegisterComponent();
	return Mesh;
}

void UWarriorKingsAnimComponent::SetWarriorHidden(bool bHidden)
{
	bWarriorHidden = bHidden;
	if (BodyMesh) { BodyMesh->SetHiddenInGame(bHidden); }
	RefreshBladeVisibility();
}

void UWarriorKingsAnimComponent::SetCeremonialHeld(bool bHeld)
{
	bCeremonialHeld = bHeld;
	RefreshBladeVisibility();
}

void UWarriorKingsAnimComponent::RefreshBladeVisibility()
{
	const bool bShowAda = !bWarriorHidden && !bCeremonialHeld && EquippedWeapon == EWarriorKingsWeapon::Ada;
	const bool bShowRifle = !bWarriorHidden && !bCeremonialHeld && EquippedWeapon == EWarriorKingsWeapon::Rifle;
	const bool bShowBow = !bWarriorHidden && !bCeremonialHeld && EquippedWeapon == EWarriorKingsWeapon::Bow;
	const bool bShowEben = !bWarriorHidden && bCeremonialHeld && EbenMesh != nullptr;
	bool bNewlyShown = BodyMesh != nullptr && !BodyMesh->bHiddenInGame && bBodyWasHidden;
	bBodyWasHidden = BodyMesh != nullptr && BodyMesh->bHiddenInGame;
	const auto Show = [&bNewlyShown](UProceduralMeshComponent* Mesh, bool bShow)
	{
		if (Mesh != nullptr)
		{
			bNewlyShown |= bShow && Mesh->bHiddenInGame;
			Mesh->SetHiddenInGame(!bShow);
		}
	};
	Show(SwordMesh, bShowAda);
	Show(RifleMesh, bShowRifle);
	Show(BowMesh, bShowBow);
	Show(ArrowMesh, bShowBow);
	Show(EbenMesh, bShowEben);
	if (bLoaded && bNewlyShown)
	{
		// Hidden parts are not skinned, so bring this one up to date before it is drawn.
		ApplyPose();
	}
}

void UWarriorKingsAnimComponent::ChooseClip()
{
	if (bAttacking)
	{
		return;
	}
	const bool bStride = Speed > WarriorAnim::IdleSpeed;
	const TCHAR* Gait = WarriorAnim::GaitFor(Speed).Name;
	FString Name;
	if (EquippedWeapon == EWarriorKingsWeapon::Ada)
	{
		Name = bStride ? Gait : TEXT("Sword_Idle");
	}
	else
	{
		Name = FString(EquippedWeapon == EWarriorKingsWeapon::Rifle ? TEXT("Rifle_") : TEXT("Bow_")) + (bStride ? Gait : TEXT("Idle"));
	}
	const int32 Clip = WarriorAnim::FindClip(Name);
	if (Layers.Num() == 0 || Layers.Last().Clip != Clip)
	{
		StartClip(Clip, bStride, bStride ? WarriorAnim::StrideFade : WarriorAnim::IdleFade);
	}
}

void UWarriorKingsAnimComponent::StartClip(int32 Clip, bool bStride, float FadeTime)
{
	if (!WarriorAnim::GAsset.Clips.IsValidIndex(Clip))
	{
		// A missing clip shows the first one, so a wrong file is visible instead of freezing the warrior.
		Clip = 0;
	}
	FPoseLayer Layer;
	Layer.Clip = Clip;
	Layer.bStride = bStride;
	Layer.FadeTime = FadeTime;
	Layer.Alpha = Layers.Num() == 0 ? 1.0f : 0.0f;
	Layers.Add(Layer);
	if (Layers.Num() > 4)
	{
		Layers.RemoveAt(0);
	}
}

void UWarriorKingsAnimComponent::AdvanceLayers(float DeltaTime)
{
	const WarriorAnim::FGait& Gait = WarriorAnim::GaitFor(Speed);
	const float PlayRate = FMath::Clamp(Speed / Gait.GroundSpeed, WarriorAnim::MinPlayRate, WarriorAnim::MaxPlayRate);
	for (int32 Index = Layers.Num() - 1; Index >= 0; --Index)
	{
		FPoseLayer& Layer = Layers[Index];
		Layer.Time += DeltaTime;
		Layer.Alpha = Layer.FadeTime > 0.0f ? FMath::Min(1.0f, Layer.Alpha + DeltaTime / Layer.FadeTime) : 1.0f;
		if (Layer.Alpha >= 1.0f && Index > 0)
		{
			// Fully faded in: nothing below can be seen any more.
			Layers.RemoveAt(0, Index);
			break;
		}
	}
	const FPoseLayer& Top = Layers.Last();
	if (Top.bStride)
	{
		StridePhase = FMath::Frac(StridePhase + DeltaTime * PlayRate / WarriorAnim::ClipDuration(WarriorAnim::GAsset.Clips[Top.Clip]));
	}
}

void UWarriorKingsAnimComponent::TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction)
{
	Super::TickComponent(DeltaTime, TickType, ThisTickFunction);
	if (!bLoaded)
	{
		return;
	}

	ChooseClip();
	const float PreviousTime = Layers.Last().Time;
	AdvanceLayers(DeltaTime);
	if (bAttacking)
	{
		const float AttackTime = Layers.Last().Time;
		if (bRifleShotArmed && PreviousTime < 0.67f && AttackTime >= 0.67f)
		{
			bRifleShotPending = true;
			bRifleShotArmed = false;
		}
		if (bBowReleaseArmed && PreviousTime < 1.29f && AttackTime >= 1.29f)
		{
			bBowReleasePending = true;
			bBowReleaseArmed = false;
		}
		if (AttackTime >= WarriorAnim::ClipDuration(WarriorAnim::GAsset.Clips[Layers.Last().Clip]))
		{
			bAttacking = false;
			ChooseClip();
		}
	}
	ApplyPose();
}

void UWarriorKingsAnimComponent::ApplyPose()
{
	if (Layers.Num() == 0 || BodyMesh == nullptr || SwordMesh == nullptr)
	{
		return;
	}

	// Blend whole bone matrices once per frame, then skin each visible vertex from the result.
	const int32 PaletteSize = WarriorAnim::GAsset.BoneCount * 16;
	Palette.SetNumUninitialized(PaletteSize);
	bool bFirst = true;
	for (const FPoseLayer& Layer : Layers)
	{
		const WarriorAnim::FClip& Clip = WarriorAnim::GAsset.Clips[Layer.Clip];
		if (Clip.FrameCount <= 0)
		{
			continue;
		}
		const float Duration = WarriorAnim::ClipDuration(Clip);
		float SampleTime = FMath::Min(Layer.Time, Duration);
		if (Layer.bStride)
		{
			SampleTime = StridePhase * Duration;
		}
		else if (Clip.bLoop)
		{
			SampleTime = FMath::Fmod(Layer.Time, Duration);
		}
		const float FrameFloat = SampleTime * Clip.Fps;
		const int32 FrameA = FMath::Clamp(FMath::FloorToInt(FrameFloat), 0, Clip.FrameCount - 1);
		const int32 FrameB = FMath::Min(FrameA + 1, Clip.FrameCount - 1);
		const float Alpha = FMath::Clamp(FrameFloat - static_cast<float>(FrameA), 0.0f, 1.0f);
		const float Weight = bFirst ? 1.0f : FMath::SmoothStep(0.0f, 1.0f, Layer.Alpha);
		bFirst = false;

		const float* MatrixA = Clip.Matrices.GetData() + FrameA * PaletteSize;
		const float* MatrixB = Clip.Matrices.GetData() + FrameB * PaletteSize;
		for (int32 Index = 0; Index < PaletteSize; ++Index)
		{
			const float Value = MatrixA[Index] + (MatrixB[Index] - MatrixA[Index]) * Alpha;
			Palette[Index] = Weight >= 1.0f ? Value : Palette[Index] + (Value - Palette[Index]) * Weight;
		}
		HeadRelativeLocation = FMath::Lerp(HeadRelativeLocation, FMath::Lerp(Clip.Heads[FrameA], Clip.Heads[FrameB], Alpha), Weight);
		MuzzleRelativeLocation = FMath::Lerp(MuzzleRelativeLocation, FMath::Lerp(Clip.Muzzles[FrameA], Clip.Muzzles[FrameB], Alpha), Weight);
		ArrowRelativeLocation = FMath::Lerp(ArrowRelativeLocation, FMath::Lerp(Clip.Arrows[FrameA], Clip.Arrows[FrameB], Alpha), Weight);
	}

	const bool bLegacyEben = WarriorAnim::GAsset.Meshes.Num() == 3;
	UProceduralMeshComponent* Targets[6] = { BodyMesh.Get(), SwordMesh.Get(), RifleMesh.Get(), BowMesh.Get(), ArrowMesh.Get(), EbenMesh.Get() };
	TArray<FVector>* PositionSets[6] = { &BodyPositions, &SwordPositions, &RiflePositions, &BowPositions, &ArrowPositions, &EbenPositions };
	TArray<FVector>* NormalSets[6] = { &BodyNormals, &SwordNormals, &RifleNormals, &BowNormals, &ArrowNormals, &EbenNormals };
	TArray<FVector2D>* UvSets[6] = { &BodyUVs, &SwordUVs, &RifleUVs, &BowUVs, &ArrowUVs, &EbenUVs };
	TArray<FLinearColor>* ColorSets[6] = { &BodyColors, &SwordColors, &RifleColors, &BowColors, &ArrowColors, &EbenColors };
	if (bLegacyEben)
	{
		Targets[2] = EbenMesh.Get();
		PositionSets[2] = &EbenPositions;
		NormalSets[2] = &EbenNormals;
		UvSets[2] = &EbenUVs;
		ColorSets[2] = &EbenColors;
	}
	TArray<FProcMeshTangent> Tangents;

	for (int32 MeshIndex = 0; MeshIndex < WarriorAnim::GAsset.Meshes.Num() && MeshIndex < 6; ++MeshIndex)
	{
		// Skinning is the main cost, so leave out parts nobody can see. Every part is still built once, when it is loaded.
		if (Targets[MeshIndex] == nullptr || (Targets[MeshIndex]->bHiddenInGame && Targets[MeshIndex]->GetNumSections() > 0))
		{
			continue;
		}
		const WarriorAnim::FMesh& Source = WarriorAnim::GAsset.Meshes[MeshIndex];
		TArray<FVector>& Positions = *PositionSets[MeshIndex];
		TArray<FVector>& Normals = *NormalSets[MeshIndex];
		TArray<FVector2D>& UVs = *UvSets[MeshIndex];
		TArray<FLinearColor>& Colors = *ColorSets[MeshIndex];
		if (Positions.Num() != Source.Vertices.Num())
		{
			Positions.SetNum(Source.Vertices.Num());
			Normals.SetNum(Source.Vertices.Num());
			UVs.SetNum(Source.Vertices.Num());
			Colors.Init(FLinearColor::White, Source.Vertices.Num());
			for (int32 VertexIndex = 0; VertexIndex < Source.Vertices.Num(); ++VertexIndex)
			{
				UVs[VertexIndex] = Source.Vertices[VertexIndex].UV;
			}
		}

		for (int32 VertexIndex = 0; VertexIndex < Source.Vertices.Num(); ++VertexIndex)
		{
			const WarriorAnim::FVertex& Vertex = Source.Vertices[VertexIndex];
			const FVector3f Point(Vertex.Position);
			const FVector3f Direction(Vertex.Normal);
			FVector3f Position = FVector3f::ZeroVector;
			FVector3f Normal = FVector3f::ZeroVector;
			for (int32 Influence = 0; Influence < 4; ++Influence)
			{
				const float Weight = Vertex.Weights[Influence];
				if (Weight <= 0.0f || Vertex.Bones[Influence] >= WarriorAnim::GAsset.BoneCount)
				{
					continue;
				}
				const float* M = Palette.GetData() + Vertex.Bones[Influence] * 16;
				Position.X += Weight * (M[0] * Point.X + M[1] * Point.Y + M[2] * Point.Z + M[3]);
				Position.Y += Weight * (M[4] * Point.X + M[5] * Point.Y + M[6] * Point.Z + M[7]);
				Position.Z += Weight * (M[8] * Point.X + M[9] * Point.Y + M[10] * Point.Z + M[11]);
				Normal.X += Weight * (M[0] * Direction.X + M[1] * Direction.Y + M[2] * Direction.Z);
				Normal.Y += Weight * (M[4] * Direction.X + M[5] * Direction.Y + M[6] * Direction.Z);
				Normal.Z += Weight * (M[8] * Direction.X + M[9] * Direction.Y + M[10] * Direction.Z);
			}
			Positions[VertexIndex] = FVector(Position);
			Normals[VertexIndex] = FVector(Normal.GetSafeNormal());
		}

		if (Targets[MeshIndex]->GetNumSections() == 0)
		{
			Targets[MeshIndex]->CreateMeshSection_LinearColor(0, Positions, Source.Triangles, Normals, UVs, Colors, Tangents, false);
		}
		else
		{
			Targets[MeshIndex]->UpdateMeshSection_LinearColor(0, Positions, Normals, UVs, Colors, Tangents);
		}
	}
}
